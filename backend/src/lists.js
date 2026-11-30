import { z } from "zod";
import { pool } from "./db.js";
export const pageQuery = z.object({
  page: z.coerce.number().int().min(1).max(1000000).default(1),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .transform((n) => Math.min(100, n))
    .default(20),
  q: z.string().max(200).default(""),
});
export async function page(req, sql, params, searchCols, order) {
  const { page, limit, q } = pageQuery.parse(req.query);
  const search = params.length + 1;
  const where = searchCols
    .map((c) => c + "::text ILIKE $" + search)
    .join(" OR ");
  const query = " FROM (" + sql + ") items WHERE (" + where + ")";
  const args = [...params, "%" + q + "%"];
  const {
    rows: [{ total }],
  } = await pool.query("SELECT count(*)::int total" + query, args);
  const { rows } = await pool.query(
    "SELECT *" +
      query +
      " ORDER BY " +
      order +
      " LIMIT $" +
      (search + 1) +
      " OFFSET $" +
      (search + 2),
    [...args, limit, (page - 1) * limit],
  );
  return { rows, total, page, limit };
}
