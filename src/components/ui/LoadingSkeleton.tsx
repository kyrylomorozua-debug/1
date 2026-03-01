export default function LoadingSkeleton() {
  return (
    <div className="max-w-6xl mx-auto space-y-8 animate-pulse">
      <div className="flex items-center justify-between">
        <div className="h-10 w-48 bg-black/5 rounded-xl"></div>
        <div className="h-10 w-32 bg-black/5 rounded-full"></div>
      </div>
      <div className="apple-card h-96 bg-white p-8 space-y-6">
        <div className="h-8 w-full bg-black/5 rounded-lg"></div>
        <div className="space-y-4">
          <div className="h-4 w-full bg-black/5 rounded"></div>
          <div className="h-4 w-full bg-black/5 rounded"></div>
          <div className="h-4 w-full bg-black/5 rounded"></div>
          <div className="h-4 w-full bg-black/5 rounded"></div>
        </div>
      </div>
    </div>
  );
}
