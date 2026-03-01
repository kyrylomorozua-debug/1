export default function PlaceholderPage({ title }: { title: string }) {
  return (
    <div className="max-w-6xl mx-auto space-y-8">
      <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
      <div className="apple-card p-20 flex flex-col items-center justify-center text-center space-y-4">
        <div className="w-16 h-16 rounded-full bg-black/5 flex items-center justify-center text-black/20">
          <span className="text-2xl font-bold">?</span>
        </div>
        <div>
          <h2 className="text-xl font-semibold">Розділ у розробці</h2>
          <p className="text-black/40">Ця сторінка буде доступна у наступних оновленнях.</p>
        </div>
      </div>
    </div>
  );
}
