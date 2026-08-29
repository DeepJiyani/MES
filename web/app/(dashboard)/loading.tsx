export default function Loading() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6 animate-pulse">
      <div className="flex items-center justify-between">
        <div className="space-y-2">
          <div className="h-8 w-56 bg-slate-200 rounded"></div>
          <div className="h-4 w-72 bg-slate-100 rounded"></div>
        </div>
        <div className="h-9 w-32 bg-slate-200 rounded"></div>
      </div>
      <div className="bg-white rounded-lg shadow border border-slate-200 p-6 space-y-4">
        <div className="h-10 bg-slate-100 rounded"></div>
        <div className="h-12 bg-slate-50 rounded"></div>
        <div className="h-12 bg-slate-50 rounded"></div>
        <div className="h-12 bg-slate-50 rounded"></div>
      </div>
    </div>
  );
}
