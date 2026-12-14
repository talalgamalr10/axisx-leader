export default function Setup({ error }: { error?: string }) {
  return (
    <main className="wrap">
      <div className="card stack">
        <h2>الموقع لسه محتاج يتوصل بقاعدة البيانات</h2>
        <p className="muted">حط SUPABASE_URL و SUPABASE_SERVICE_ROLE_KEY في إعدادات Vercel، وشغّل ملف supabase/schema.sql وبعده seed.sql في Supabase.</p>
        {error && <p className="bad">{error}</p>}
      </div>
    </main>
  );
}
