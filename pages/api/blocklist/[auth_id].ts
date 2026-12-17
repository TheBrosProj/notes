import { HttpError, methodNotAllowed, withAuth } from "@/lib/api-auth";
import { blocklistSchema } from "@/lib/schemas";

function normalizeDomain(raw: string): string | null {
  let value = raw.trim().toLowerCase();
  if (!value) return null;
  try {
    const url = new URL(value.includes("://") ? value : `https://${value}`);
    value = url.hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
  if (!/^[a-z0-9.-]+$/.test(value) || !value.includes(".")) return null;
  return value;
}

export default withAuth(async ({ req, res, prisma, userId, dbUser }) => {
  const authId = typeof req.query.auth_id === "string" ? req.query.auth_id : "";
  if (authId !== userId) {
    throw new HttpError(403, "Forbidden");
  }

  if (req.method === "GET") {
    res.status(200).json(dbUser.blocklist);
    return;
  }

  if (req.method === "PUT") {
    const { blocklist } = blocklistSchema.parse(req.body);
    const normalized = new Set<string>();
    for (const raw of blocklist) {
      const domain = normalizeDomain(raw);
      if (!domain) throw new HttpError(400, `Invalid domain: ${raw}`);
      normalized.add(domain);
    }
    const updated = await prisma.user.update({
      where: { id: userId },
      data: { blocklist: [...normalized] },
      select: { blocklist: true },
    });
    res.status(200).json(updated.blocklist);
    return;
  }

  if (req.method === "DELETE") {
    const item = typeof req.body?.item === "string" ? req.body.item : "";
    const domain = normalizeDomain(item);
    if (!domain) throw new HttpError(400, "Invalid domain");
    const updated = await prisma.user.update({
      where: { id: userId },
      data: {
        blocklist: dbUser.blocklist.filter((entry) => entry !== domain),
      },
      select: { blocklist: true },
    });
    res.status(200).json(updated.blocklist);
    return;
  }

  methodNotAllowed(res, ["GET", "PUT", "DELETE"]);
});
