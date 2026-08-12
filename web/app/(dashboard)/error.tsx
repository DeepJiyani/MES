"use client";

import { useEffect } from 'react';
import Link from 'next/link';

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="flex h-full flex-col items-center justify-center p-6 bg-red-50 text-red-900 rounded-lg m-6 border border-red-200">
      <h2 className="text-2xl font-bold mb-4">Something went wrong!</h2>
      <p className="mb-6">{error.message || 'An unexpected error occurred.'}</p>
      <div className="flex gap-4">
        <button
          onClick={() => reset()}
          className="bg-red-600 hover:bg-red-700 text-white font-semibold py-2 px-4 rounded"
        >
          Try again
        </button>
        <Link
          href="/"
          className="bg-white hover:bg-gray-100 text-gray-800 font-semibold py-2 px-4 rounded border border-gray-400"
        >
          Go back home
        </Link>
      </div>
    </div>
  );
}
