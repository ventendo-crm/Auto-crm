import assert from "node:assert/strict";
import { Readable } from "node:stream";
import { describe, it } from "node:test";
import {
  DealBackupSource,
  buildDealBackupDocument,
} from "@/lib/backup/deal-backup-document";
import { readDealBackupArchive } from "@/lib/backup/read-deal-backup";
import { createStoredZipStream, readStoredZip, storedZipByteLength } from "@/lib/backup/zip-store";

const files = new Map<string, Buffer>([
  ["/api/uploads/100-contract.pdf", Buffer.from("contract-bytes")],
  ["/api/uploads/media-deal-photo.jpg", Buffer.from("photo-bytes")],
]);

function sourceDeal(): DealBackupSource {
  const manager = {
    id: "manager1",
    name: "Анна",
    email: "anna@example.com",
    passwordHash: "secret-hash",
    telegramChatId: "12345",
  };

  return {
    id: "deal1",
    clientName: "Иван Петров",
    phone: "+79990000000",
    email: "ivan@example.com",
    vin: "VIN123",
    carBrand: "Li",
    carModel: "L7",
    carYear: 2024,
    purchasePrice: 100,
    prepayment: 10,
    balance: 90,
    destinationCity: "Москва",
    destinationCountry: "Россия",
    customFields: { color: "белый" },
    currentStage: "SEARCH",
    stageEnteredAt: "2026-01-01T00:00:00.000Z",
    stageReminderEnabled: false,
    stageReminderIntervalDays: 1,
    stageReminderSendTime: "10:00",
    stageReminderTimeZone: "Europe/Moscow",
    stageReminderNextAt: null,
    expectedArrival: null,
    actualArrival: null,
    priority: 1,
    inspectionLink: null,
    chinaAutotecaLink: null,
    searchProcessExchangeRate: null,
    importProcessEnabled: true,
    carCarrierDestinationLat: null,
    carCarrierDestinationLng: null,
    carCarrierDestinationTitle: "",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-02T00:00:00.000Z",
    manager,
    clientUser: manager,
    managerAssignments: [{ manager }],
    documents: [
      {
        id: "doc1",
        type: "contract",
        status: "RECEIVED",
        fileUrl: "/api/uploads/100-contract.pdf",
        uploadedAt: "2026-01-02T00:00:00.000Z",
        uploadedBy: manager,
      },
      {
        id: "doc2",
        type: "invoice",
        status: "PENDING",
        fileUrl: null,
        uploadedAt: null,
        uploadedBy: null,
      },
    ],
    comments: [{ id: "comment1", text: "Ждём фото", createdAt: "2026-01-02T00:00:00.000Z", author: manager }],
    stageHistory: [],
    tasks: [],
    shipment: null,
    reminders: [],
    colleagueRequests: [],
    additionalOptions: [],
    expenses: [],
    customsEstimates: [],
    searchProcessEntries: [
      {
        id: "search1",
        description: "Вариант",
        clientFeedback: null,
        clientFeedbackAt: null,
        publishedAt: null,
        sortOrder: 0,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
        catalogVehicle: {
          id: "catalog1",
          titleRu: "Li L7",
          titleZh: "",
          brand: "Li",
          model: "L7",
          carYear: 2024,
          vin: null,
          priceCny: 999,
        } as DealBackupSource["searchProcessEntries"][number]["catalogVehicle"],
        media: [
          {
            id: "mediaSearch",
            type: "PHOTO",
            fileName: "variant.jpg",
            fileUrl: "/api/uploads/media-deal-photo.jpg",
            thumbnailUrl: "/api/uploads/media-deal-photo.jpg",
            size: 11,
            uploadedAt: "2026-01-01T00:00:00.000Z",
            uploadedBy: manager,
            searchProcessEntryId: "search1",
          },
        ],
        customsEstimate: null,
      },
    ],
    importProcessEntries: [],
    carCarrierTrackingPoints: [],
    media: [
      {
        id: "mediaSearch",
        type: "PHOTO",
        fileName: "variant.jpg",
        fileUrl: "/api/uploads/media-deal-photo.jpg",
        thumbnailUrl: "/api/uploads/media-deal-photo.jpg",
        size: 11,
        uploadedAt: "2026-01-01T00:00:00.000Z",
        uploadedBy: manager,
        searchProcessEntryId: "search1",
      },
      {
        id: "mediaGallery",
        type: "PHOTO",
        fileName: "gone.jpg",
        fileUrl: "/api/uploads/missing.jpg",
        thumbnailUrl: null,
        size: 4,
        uploadedAt: "2026-01-03T00:00:00.000Z",
        uploadedBy: null,
      },
    ],
  };
}

async function resolveFile(request: { storedKey: string | null; fileName: string; zipPath: string }) {
  if (!request.storedKey || !files.has(request.storedKey)) {
    return { path: null, fileName: request.fileName, size: null, missing: true };
  }
  const body = files.get(request.storedKey)!;
  return { path: request.zipPath, fileName: request.fileName, size: body.length, missing: false };
}

async function readStream(stream: Readable): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

describe("deal backup document", () => {
  it("keeps deal files and drops secrets", async () => {
    const document = await buildDealBackupDocument({
      company: { id: "company1", name: "Демо", telegramBotToken: "bot-secret" } as {
        id: string;
        name: string;
      },
      exportedAt: "2026-12-16T00:00:00.000Z",
      deals: [sourceDeal()],
      resolveFile,
    });

    assert.equal(document.format, "auto-crm.deals");
    assert.equal(document.version, 1);
    assert.equal(document.company.name, "Демо");
    assert.equal(document.counts.deals, 1);
    assert.equal(document.counts.documents, 2);
    assert.equal(document.counts.media, 2);
    assert.equal(document.counts.files, 2);
    assert.equal(document.counts.missingFiles, 2);

    const deal = document.deals[0];
    assert.equal(deal.clientName, "Иван Петров");
    assert.equal(deal.manager?.email, "anna@example.com");
    assert.equal(deal.documents[0].file.path, "files/documents/doc1.pdf");
    assert.equal(deal.documents[0].file.fileName, "contract.pdf");
    assert.equal(deal.documents[1].file.missing, true);
    assert.equal(deal.documents[1].file.path, null);
    assert.equal(deal.media.length, 1);
    assert.equal(deal.media[0].id, "mediaGallery");
    assert.equal(deal.media[0].file.missing, true);
    assert.equal(deal.searchProcessEntries[0].media[0].file.path, "files/media/mediaSearch.jpg");
    assert.equal(deal.searchProcessEntries[0].media[0].thumbnail?.path, "files/media/mediaSearch.jpg");
    assert.equal(deal.searchProcessEntries[0].catalogVehicle?.titleRu, "Li L7");
    assert.equal("priceCny" in (deal.searchProcessEntries[0].catalogVehicle ?? {}), false);

    const json = JSON.stringify(document);
    assert.equal(json.includes("secret-hash"), false);
    assert.equal(json.includes("telegramChatId"), false);
    assert.equal(json.includes("bot-secret"), false);
    assert.equal(json.includes("/api/uploads/"), false);
    assert.equal(json.includes("passwordHash"), false);
  });
});

describe("stored zip", () => {
  it("roundtrips backup.json and file bytes", async () => {
    const json = Buffer.from('{"format":"auto-crm.deals"}\n', "utf8");
    const pdf = Buffer.from("contract-bytes");
    const stream = createStoredZipStream([
      { name: "backup.json", size: json.length, open: () => Readable.from([json]) },
      { name: "files/documents/doc1.pdf", size: pdf.length, open: () => Readable.from([pdf]) },
    ]);

    const packedBytes = await readStream(stream);
    assert.equal(
      packedBytes.length,
      storedZipByteLength([
        { name: "backup.json", size: json.length },
        { name: "files/documents/doc1.pdf", size: pdf.length },
      ]),
    );
    const packed = await readStoredZip(packedBytes);
    assert.deepEqual(packed.get("backup.json"), json);
    assert.deepEqual(packed.get("files/documents/doc1.pdf"), pdf);
  });

  it("counts utf-8 names in the zip length", async () => {
    const body = Buffer.from("договор");
    const name = "files/документы/договор.pdf";
    const bytes = await zipBytes([{ name, body }]);
    assert.equal(bytes.length, storedZipByteLength([{ name, size: body.length }]));
  });

  it("rejects a path that leaves the archive", () => {
    assert.throws(() => createStoredZipStream([{ name: "../secret.txt", size: 0, open: () => Readable.from([]) }]));
  });
});

async function zipBytes(entries: { name: string; body: Buffer }[]): Promise<Buffer> {
  const stream = createStoredZipStream(
    entries.map((entry) => ({
      name: entry.name,
      size: entry.body.length,
      open: () => Readable.from([entry.body]),
    })),
  );
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

function backupJson(file: { path: string | null; missing: boolean }) {
  return Buffer.from(
    JSON.stringify({
      format: "auto-crm.deals",
      version: 1,
      exportedAt: "2026-12-16T00:00:00.000Z",
      company: { id: "company1", name: "Демо" },
      counts: { deals: 1, documents: 1, media: 0, files: file.missing ? 0 : 1, missingFiles: file.missing ? 1 : 0 },
      deals: [
        {
          id: "deal1",
          clientName: "Иван",
          vin: "VIN1",
          currentStage: "SEARCH",
          documents: [
            {
              id: "doc1",
              type: "CONTRACT",
              status: "RECEIVED",
              file: { path: file.path, fileName: "contract.pdf", size: 8, missing: file.missing },
            },
          ],
        },
      ],
    }),
    "utf8",
  );
}

describe("read deal backup archive", () => {
  it("reads backup.json and the document file", async () => {
    const pdf = Buffer.from("contract");
    const archive = await readDealBackupArchive(
      await zipBytes([
        { name: "backup.json", body: backupJson({ path: "files/documents/doc1.pdf", missing: false }) },
        { name: "files/documents/doc1.pdf", body: pdf },
      ]),
    );

    assert.equal(archive.document.deals[0].clientName, "Иван");
    assert.deepEqual(archive.files.get("files/documents/doc1.pdf"), pdf);
  });

  it("accepts a document whose file was already missing", async () => {
    const archive = await readDealBackupArchive(
      await zipBytes([{ name: "backup.json", body: backupJson({ path: null, missing: true }) }]),
    );
    assert.equal(archive.document.deals[0].documents[0].file.missing, true);
  });

  it("rejects a copy that claims a file the archive does not contain", async () => {
    await assert.rejects(
      async () =>
        readDealBackupArchive(
          await zipBytes([{ name: "backup.json", body: backupJson({ path: "files/documents/doc1.pdf", missing: false }) }]),
        ),
      /не хватает файла/,
    );
  });

  it("rejects another file format", async () => {
    const json = Buffer.from(JSON.stringify({ format: "other", version: 1, company: { name: "Демо" }, deals: [] }), "utf8");
    await assert.rejects(
      async () => readDealBackupArchive(await zipBytes([{ name: "backup.json", body: json }])),
      /не резервная копия/,
    );
  });
});
