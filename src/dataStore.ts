import { pool } from './db';

type DataType = 'products' | 'orders' | 'customers' | 'reservations' | 'bank_transactions' | 'status_configs' | 'inventory_docs' | 'stock_movements' | 'production_orders' | 'workers' | 'mono_invoices' | 'mono_acquiring_payments' | 'materials' | 'material_receipts';

export async function readData<T>(type: DataType): Promise<T[]> {
  try {
    const res = await pool.query('SELECT value FROM kv_store WHERE key = $1', [type]);
    if (res.rows.length > 0) {
      return res.rows[0].value as T[];
    }
    return []; // Key not found, return empty array
  } catch (error) {
    console.error(`Failed to read data for ${type}:`, error);
    throw error;
  }
}

export async function writeData<T>(type: DataType, data: T[]): Promise<void> {
  try {
    const query = `
      INSERT INTO kv_store (key, value, updated_at)
      VALUES ($1, $2, NOW())
      ON CONFLICT (key)
      DO UPDATE SET value = $2, updated_at = NOW();
    `;
    await pool.query(query, [type, JSON.stringify(data)]);
  } catch (error) {
    console.error(`Failed to write data for ${type}:`, error);
    throw error;
  }
}
