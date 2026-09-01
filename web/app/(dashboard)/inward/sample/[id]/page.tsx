"use client";

import { useParams } from 'next/navigation';
import { InwardDetailView } from '@/components/inward/InwardDetailView';

export default function InwardSampleDetailPage() {
  const params = useParams();
  const id = params?.id as string;

  return <InwardDetailView id={id} expectedType="SAMPLE" />;
}
