import { NextResponse } from "next/server";
import { withPublic } from "@/lib/api-handler";
import { error } from "@/lib/api-response";
import { openPublicOfferFile, uploadContentDisposition } from "@/lib/services/calculator-offers";

export const runtime = "nodejs";

function offerFileHeaders(params: {
  contentType: string;
  fileName: string;
  size: number;
  rangeStart?: number;
  rangeEnd?: number;
  unsatisfiable?: boolean;
}): Headers {
  const headers = new Headers({
    "Content-Type": params.contentType,
    "Content-Disposition": uploadContentDisposition(params.fileName, false),
    "Cache-Control": "public, max-age=86400, immutable",
    "Accept-Ranges": "bytes",
  });

  if (params.unsatisfiable) {
    headers.set("Content-Range", `bytes */${params.size}`);
    return headers;
  }

  if (params.rangeStart != null && params.rangeEnd != null) {
    headers.set("Content-Range", `bytes ${params.rangeStart}-${params.rangeEnd}/${params.size}`);
    headers.set("Content-Length", String(params.rangeEnd - params.rangeStart + 1));
    return headers;
  }

  headers.set("Content-Length", String(params.size));
  return headers;
}

export const GET = withPublic(async (request, { params }) => {
  try {
    const file = await openPublicOfferFile(params.token, params.name, request.headers.get("range"));
    if (file.status === 416 || !file.stream) {
      return new NextResponse(null, {
        status: 416,
        headers: offerFileHeaders({
          contentType: file.contentType,
          fileName: file.downloadName,
          size: file.size,
          unsatisfiable: true,
        }),
      });
    }
    return new NextResponse(file.stream, {
      status: file.status,
      headers: offerFileHeaders({
        contentType: file.contentType,
        fileName: file.downloadName,
        size: file.size,
        rangeStart: file.range?.start,
        rangeEnd: file.range?.end,
      }),
    });
  } catch (err) {
    if (err instanceof Error) {
      if (err.message === "NOT_FOUND" || err.message === "Not found") {
        return error("Файл не найден", 404);
      }
      if (err.message === "EXPIRED") return error("Ссылка истекла", 410);
    }
    throw err;
  }
});
