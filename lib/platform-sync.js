// Сэтгүүлийн дугааруудыг сэтгүүлийн мерчантын (merchant_id, user_id) бүтээгдэхүүн болгон маркетад гаргах (Админ > Маркет товч).
// Дугаар бүр: хэвлэмэл үнэ (print_price), 100 ширхэг үлдэгдэл, 0.5 кг, нийтлэгдсэн.
// Багц: бүх дугаар, үнэ = дугааруудын үнийн нийлбэр, 2 кг, нийтлэгдсэн. Гишүүнчлэл: үнэгүй тул ноорог.
// Дахин ажиллахад аюулгүй: зөвхөн үлдэгдэл/үнэ бөглөөгүй ноорог, шинэ дугаарт хүрнэ.
export const platformSync = (sql, { merchant_id = null, user_id = null } = {}) => [
  sql`INSERT INTO products (seller, merchant_id, user_id, kind, issue_id, status, title, type, description, price, stock, delivery, sort, published_at)
    SELECT 'platform', ${merchant_id}::int, ${user_id}::int, 'item', i.id, CASE WHEN i.print_price > 0 THEN 'published' ELSE 'draft' END,
      '#' || i.number || ' ' || i.title, 'Сэтгүүл',
      i.title || '. ' || CASE WHEN i.pages > 0 THEN i.pages || ' нүүр. ' ELSE '' END || 'Хэвлэмэл сэтгүүл.',
      NULLIF(i.print_price, 0), 100,
      '{"method":"ubcab","weight":0.5,"size":"S","from":"Улаанбаатар"}'::jsonb, i.number,
      CASE WHEN i.print_price > 0 THEN now() END
    FROM magazine_issues i
    WHERE i.status = 'published' AND NOT EXISTS (SELECT 1 FROM products p WHERE p.issue_id = i.id AND p.seller = 'platform')`,
  sql`UPDATE products p SET
      price = COALESCE(p.price, NULLIF(i.print_price, 0)),
      stock = 100,
      delivery = CASE WHEN p.delivery->>'weight' IS NULL THEN jsonb_set(p.delivery, '{weight}', '0.5') ELSE p.delivery END,
      status = CASE WHEN COALESCE(p.price, NULLIF(i.print_price, 0)) IS NOT NULL THEN 'published' ELSE p.status END,
      published_at = CASE WHEN COALESCE(p.price, NULLIF(i.print_price, 0)) IS NOT NULL THEN COALESCE(p.published_at, now()) END,
      updated_at = now()
    FROM magazine_issues i
    WHERE i.id = p.issue_id AND p.seller = 'platform' AND p.kind = 'item' AND p.status = 'draft' AND p.stock IS NULL`,
  sql`INSERT INTO products (seller, merchant_id, user_id, kind, bundle_ids, status, title, type, description, delivery, sort)
    SELECT 'platform', ${merchant_id}::int, ${user_id}::int, 'bundle', c.ids, 'draft', c.n || ' дугаар багцаар', 'Сэтгүүл',
      'Багцад: ' || c.names || '.', '{"method":"ubcab","weight":2,"size":"M","from":"Улаанбаатар"}'::jsonb, 100
    FROM (SELECT array_agg(p.id ORDER BY i.number) AS ids, count(*) AS n, string_agg('Дугаар ' || i.number, ', ' ORDER BY i.number) AS names
          FROM products p JOIN magazine_issues i ON i.id = p.issue_id WHERE p.seller = 'platform' AND p.kind = 'item') c
    WHERE c.n >= 2 AND NOT EXISTS (SELECT 1 FROM products WHERE seller = 'platform' AND kind = 'bundle')`,
  sql`UPDATE products b SET
      bundle_ids = c.ids,
      title = regexp_replace(b.title, '\\d+ дугаар багцаар', c.n || ' дугаар багцаар'),
      price = CASE WHEN b.status = 'draft' AND b.price IS NULL AND c.unpriced = 0 THEN c.total ELSE b.price END,
      delivery = CASE WHEN b.delivery->>'weight' IS NULL THEN jsonb_set(b.delivery, '{weight}', '2') ELSE b.delivery END,
      status = CASE WHEN b.status = 'draft' AND b.price IS NULL AND c.unpriced = 0 THEN 'published' ELSE b.status END,
      published_at = CASE WHEN b.status = 'draft' AND b.price IS NULL AND c.unpriced = 0 THEN now() ELSE b.published_at END,
      updated_at = now()
    FROM (SELECT array_agg(p.id ORDER BY i.number) AS ids, count(*) AS n, sum(p.price)::int AS total, count(*) FILTER (WHERE p.price IS NULL) AS unpriced
          FROM products p JOIN magazine_issues i ON i.id = p.issue_id WHERE p.seller = 'platform' AND p.kind = 'item') c
    WHERE b.seller = 'platform' AND b.kind = 'bundle' AND c.n >= 1`,
  sql`INSERT INTO products (seller, merchant_id, user_id, kind, months, status, title, type, description, delivery, sort)
    SELECT 'platform', ${merchant_id}::int, ${user_id}::int, 'membership', 12, 'draft', 'Жилийн гишүүнчлэл', 'Дижитал бүтээгдэхүүн', '', '{"method":"digital"}'::jsonb, 200
    WHERE NOT EXISTS (SELECT 1 FROM products WHERE seller = 'platform' AND kind = 'membership')`,
];
