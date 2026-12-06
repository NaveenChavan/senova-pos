import { getDatabase } from '../db';

type Db = ReturnType<typeof getDatabase>;

export type TableOrderItem = {
  product_id: string;
  variant_id: string | null;
  quantity: number;
};

export const MAX_TABLE_ORDER_QUANTITY = 20;
export const TABLE_ORDER_TOKEN = /^[a-f0-9]{32}$/;

export type TableOrderLink = {
  table_id: string;
  number: string;
  status: string;
  issued_by: string;
};

export function findTableOrderLink(db: Db, token: string): TableOrderLink | undefined {
  if (!TABLE_ORDER_TOKEN.test(token)) return undefined;
  return db
    .prepare(`
    SELECT l.table_id, t.number, t.status, l.issued_by
    FROM table_order_links l
    JOIN tables t ON t.id = l.table_id AND t.is_active = 1
    JOIN users u ON u.id = l.issued_by AND u.is_active = 1
    WHERE l.token = ?
  `)
    .get(token) as TableOrderLink | undefined;
}

export function tableOrderMenu(db: Db) {
  return db
    .prepare(`
    SELECT p.id AS product_id, v.id AS variant_id, p.name, p.description,
      v.name AS variant_name, COALESCE(v.price, p.price) AS price, c.name AS category
    FROM products p
    LEFT JOIN categories c ON c.id = p.category_id
    LEFT JOIN product_variants v ON v.product_id = p.id AND v.is_active = 1
    WHERE p.is_active = 1 AND p.deleted_at IS NULL AND COALESCE(c.is_active, 1) = 1
      AND NOT EXISTS (
        SELECT 1 FROM addon_groups g
        WHERE g.is_active = 1 AND (g.is_required = 1 OR g.min_selection > 0)
          AND (EXISTS (
            SELECT 1 FROM addon_group_product gp
            WHERE gp.product_id = p.id AND gp.addon_group_id = g.id
          ) OR EXISTS (
            SELECT 1 FROM category_addon_groups gc
            WHERE gc.category_id = p.category_id AND gc.addon_group_id = g.id
          ))
      )
    ORDER BY c.sort_order, c.name, p.sort_order, p.name, v.sort_order, v.name
  `)
    .all() as Array<{
    product_id: string;
    variant_id: string | null;
    name: string;
    description: string | null;
    variant_name: string | null;
    price: number;
    category: string | null;
  }>;
}
