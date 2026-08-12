import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="flex h-full flex-col items-center justify-center p-6 text-gray-800">
      <h2 className="text-4xl font-bold mb-4 text-blue-600">404</h2>
      <h3 className="text-xl font-semibold mb-2">Page Not Found</h3>
      <p className="mb-6 text-gray-500">Could not find requested resource.</p>
      <Link
        href="/"
        className="bg-blue-600 hover:bg-blue-700 text-white font-semibold py-2 px-4 rounded transition-colors"
      >
        Return Home
      </Link>
    </div>
  );
}
