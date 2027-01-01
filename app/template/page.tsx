'use client';
import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { EditorPage } from '@/components/Editor';

function Open() {
  const id = Number(useSearchParams().get('id'));
  return <EditorPage key={id} kind="template" id={id} />;
}

export default function Page() {
  return <Suspense><Open /></Suspense>;
}
