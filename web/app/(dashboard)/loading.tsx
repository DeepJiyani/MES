export default function Loading() {
  return (
    <div className="flex h-full w-full items-center justify-center bg-gray-50 bg-opacity-75 z-50">
      <div className="flex flex-col items-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mb-4"></div>
        <p className="text-blue-600 font-medium">Loading...</p>
      </div>
    </div>
  );
}
