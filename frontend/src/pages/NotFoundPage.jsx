import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

export default function NotFoundPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 py-16 text-center">
      <p className="font-code text-sm font-semibold tracking-widest text-[#0F766E]">404</p>
      <h1 className="font-editorial text-3xl text-[#13294B] mt-2">Page not found</h1>
      <p className="text-slate-600 mt-3">The page you are looking for does not exist.</p>
      <Link to="/" className="inline-flex items-center gap-1.5 mt-6 text-sm font-semibold text-[#0F766E] hover:underline">
        <ArrowLeft className="w-4 h-4" /> Back to Library
      </Link>
    </div>
  );
}
