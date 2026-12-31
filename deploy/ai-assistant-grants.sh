#!/usr/bin/env bash
# Serverda: AI tahlilchining faqat-o'qish roliga aynan backend/src/ai/data-assistant-schema.ts dagi
# jadval va ustunlarni ochadi, qolgan hammasini yopadi. Ro'yxat o'zgarganda yoki server ko'chganda
# (03b-create-readonly-role.sh dan keyin) `npm run build` dan so'ng ishga tushiriladi.
# `--print` — buyruqlarni faqat ko'rsatadi, bazaga tegmaydi.
set -euo pipefail
export PATH=/opt/node24/bin:$PATH
cd "$(dirname "$0")/../backend"

SQL=$(node -e '
const { ASSISTANT_TABLES } = require("./dist/ai/data-assistant-schema");
const id = (name) => JSON.stringify(name);
console.log("BEGIN;");
console.log("REVOKE ALL ON ALL TABLES IN SCHEMA public FROM ai_assistant;");
for (const [table, { columns }] of Object.entries(ASSISTANT_TABLES))
  console.log(`GRANT SELECT (${columns.map(id).join(", ")}) ON public.${id(table)} TO ai_assistant;`);
console.log("COMMIT;");')

if [ "${1:-}" = "--print" ]; then echo "$SQL"; exit 0; fi
set -a; source <(grep -E '^POSTGRES_(USER|DB)=' /opt/prodeklarant/db.env); set +a
docker exec -i prodeklarant-db psql -q -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1 <<< "$SQL"
echo "ai_assistant huquqlari yangilandi"
