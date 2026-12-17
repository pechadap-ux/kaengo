import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth";
import {run} from "@/lib/intake";

export async function GET() {
  try {
    await requirePermission("duplicates:resolve");
  } catch (e) {
    const msg = (e as Error).message;
    return NextResponse.json({ error: msg }, { status: msg === "UNAUTHORIZED" ? 401 : 403 });
  }

  const candidates = await prisma.duplicateCandidate.findMany({
    where: { status: "PENDING" },
    include: { matchedEvent: { include: { district: true, sources: true } } },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ candidates });
}

export async function POST(req: NextRequest) {
  let admin;
  try {
    admin = await requirePermission("duplicates:resolve");
  } catch (e) {
    const msg = (e as Error).message;
    return NextResponse.json({ error: msg }, { status: msg === "UNAUTHORIZED" ? 401 : 403 });
  }

  const { candidateId, action, useIncomingPoster } = await req.json();
  const candidate = await prisma.duplicateCandidate.findUnique({
    where: { id: candidateId },
    include: { matchedEvent: true },
  });
  if (!candidate) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const incoming = JSON.parse(candidate.incomingDataJson);

  if (action === "MERGE") {
    if(candidate.matchedEvent.status==="PUBLISHED"){
      try{await requirePermission("events:publish")}catch{return NextResponse.json({error:"ต้องมีสิทธิ์เผยแพร่"},{status:403})}
    }
    await prisma.eventSource.create({
      data: {
        eventId: candidate.matchedEventId,
        sourceName: incoming.sourceName || "External Source",
        sourceUrl: incoming.sourceUrl || null,
        rawPayloadJson: candidate.incomingDataJson,
      },
    });
    if (useIncomingPoster && incoming.posterUrl) {
      await prisma.event.update({
        where: { id: candidate.matchedEventId },
        data: { posterUrl: incoming.posterUrl },
      });
    }
    await prisma.duplicateCandidate.update({
      where: { id: candidate.id },
      data: { status: "MERGED", resolvedById: admin.id, resolvedAt: new Date() },
    });
  } else if (action === "KEEP_SEPARATE") {
    const result = await run("JSON", [incoming])
    if(!result.received)return NextResponse.json({error:"ส่งเข้าคิวตรวจไม่สำเร็จ"},{status:500})
    await prisma.duplicateCandidate.update({
      where: { id: candidate.id },
      data: { status: "KEPT_SEPARATE", resolvedById: admin.id, resolvedAt: new Date() },
    });
  } else {
    await prisma.duplicateCandidate.update({
      where: { id: candidate.id },
      data: { status: "REJECTED", resolvedById: admin.id, resolvedAt: new Date() },
    });
  }

  revalidatePath("/");
  revalidatePath("/calendar");
  return NextResponse.json({ ok: true });
}
