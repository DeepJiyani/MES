import postgres from 'postgres';
const sql = postgres('postgresql://postgres:postgres@localhost:5432/mill_master_mes');
async function check() {
  const res = await sql`SELECT count(*) FROM chemical_transactions WHERE transaction_type = 'ADJUSTMENT'`;
  console.log('ADJUSTMENT Count:', res);
  process.exit(0);
}
check();
