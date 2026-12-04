export default function ProjectDetailsLoading() {
  return (
    <div className="mx-auto w-full max-w-7xl space-y-5 pb-10" aria-busy="true" aria-label="Loading project details">
      <div className="h-4 w-20 animate-pulse rounded bg-ash" />

      <div className="overflow-hidden rounded-cards border border-ash bg-canvas-white">
        <div className="h-2 animate-pulse bg-ash" />
        <div className="space-y-3 p-5">
          <div className="h-3 w-28 animate-pulse rounded bg-ash" />
          <div className="h-7 w-64 max-w-full animate-pulse rounded bg-ash" />
          <div className="h-4 w-96 max-w-full animate-pulse rounded bg-ash" />
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {[0, 1].map((item) => (
          <div key={item} className="space-y-3 rounded-cards border border-ash bg-canvas-white p-4">
            <div className="h-4 w-24 animate-pulse rounded bg-ash" />
            <div className="h-5 w-48 max-w-full animate-pulse rounded bg-ash" />
          </div>
        ))}
      </div>

      <div className="h-64 animate-pulse rounded-cards border border-ash bg-canvas-white" />
    </div>
  );
}
