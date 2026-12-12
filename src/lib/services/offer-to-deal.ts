import { MAX_SEARCH_PROCESS_ENTRY_MEDIA } from "@/lib/constants";
import { snapshotOfferEquipment } from "@/lib/calculator/offer-equipment";
import {
  buildSearchVariantDescription,
  parseOfferCalcPayload,
} from "@/lib/calculator/offer-to-search";
import type { AuthUser } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { createAuditLog } from "@/lib/services/audit";
import { parseCalculatorOfferForm } from "@/lib/services/calculator-offers";
import { getCompanyWorkspaceSettings } from "@/lib/services/company-workspace";
import { assertDealMediaAccess, uploadDealMedia } from "@/lib/services/media";
import { upsertSearchProcessEntryEstimate } from "@/lib/services/search-process-entry-estimates";

export type OfferToDealResult = {
  dealId: string;
  createdCount: number;
  withEstimateCount: number;
  photosImported: number;
  entryIds: string[];
};

async function importEntryFiles(params: {
  user: AuthUser;
  dealId: string;
  entryId: string;
  photos: File[];
  estimate: File | null;
  attachEstimateImage: boolean;
}) {
  const files: File[] = params.photos.slice(0, MAX_SEARCH_PROCESS_ENTRY_MEDIA);
  if (params.attachEstimateImage && params.estimate && files.length < MAX_SEARCH_PROCESS_ENTRY_MEDIA) {
    files.push(params.estimate);
  }

  let imported = 0;
  for (const file of files) {
    try {
      await uploadDealMedia(params.user, params.dealId, file, {
        searchProcessEntryId: params.entryId,
      });
      imported += 1;
    } catch (error) {
      console.warn("[offer-to-deal] failed to import file:", file.name, error);
    }
  }
  return imported;
}

export async function addCalculatorOfferToDeal(
  user: AuthUser,
  formData: FormData,
): Promise<OfferToDealResult> {
  const dealId = String(formData.get("dealId") ?? "").trim();
  if (!dealId) {
    throw new Error("Выберите сделку");
  }

  await assertDealMediaAccess(user, dealId, true);

  const parsed = parseCalculatorOfferForm(formData);
  const workspace = await getCompanyWorkspaceSettings(user.companyId);

  const last = await prisma.searchProcessEntry.findFirst({
    where: { dealId },
    orderBy: { sortOrder: "desc" },
    select: { sortOrder: true },
  });

  let sortOrder = (last?.sortOrder ?? -1) + 1;
  const entryIds: string[] = [];
  let photosImported = 0;
  let withEstimateCount = 0;

  for (const item of parsed.items) {
    const estimateBody = parseOfferCalcPayload(item.calcJson, item.carYear);
    const description = buildSearchVariantDescription({
      vehicleTitle: item.vehicleTitle,
      mileageKm: item.mileageKm,
      carYear: item.carYear,
      equipment: snapshotOfferEquipment(item.equipmentKeys, workspace.offerEquipmentGroups),
      description: item.description,
      sourceUrl: item.sourceUrl,
      totalLabel: item.totalLabel,
      includeTotal: !estimateBody,
    });

    const entry = await prisma.searchProcessEntry.create({
      data: {
        dealId,
        description,
        sortOrder,
      },
    });
    sortOrder += 1;
    entryIds.push(entry.id);

    photosImported += await importEntryFiles({
      user,
      dealId,
      entryId: entry.id,
      photos: item.photos,
      estimate: item.estimate,
      attachEstimateImage: !estimateBody,
    });

    if (estimateBody) {
      try {
        await upsertSearchProcessEntryEstimate(user, dealId, entry.id, estimateBody);
        withEstimateCount += 1;
      } catch (error) {
        console.warn("[offer-to-deal] failed to save estimate:", entry.id, error);
        if (item.estimate) {
          photosImported += await importEntryFiles({
            user,
            dealId,
            entryId: entry.id,
            photos: [],
            estimate: item.estimate,
            attachEstimateImage: true,
          });
        }
      }
    }

    await createAuditLog({
      userId: user.id,
      entity: "SearchProcessEntry",
      entityId: entry.id,
      action: "CREATE_FROM_OFFER",
      newValue: {
        dealId,
        sortOrder: entry.sortOrder,
        variantNumber: entry.sortOrder + 1,
        hasEstimate: Boolean(estimateBody),
      },
    });
  }

  return {
    dealId,
    createdCount: entryIds.length,
    withEstimateCount,
    photosImported,
    entryIds,
  };
}
