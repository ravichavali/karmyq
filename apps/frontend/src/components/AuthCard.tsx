import type { ReactNode } from 'react'
import Head from 'next/head'
import AuthBrandHeader from './AuthBrandHeader'

/** The card of the pages that work signed out: getting back in, and the links in an email (Sprint 164). */
export default function AuthCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <Head>
        <title>{`${title} - Karmyq`}</title>
      </Head>
      <div className="min-h-screen bg-gradient-to-b from-primary-light to-surface-raised flex items-center justify-center px-4">
        <main className="max-w-md w-full">
          <AuthBrandHeader />
          <div className="bg-surface-raised rounded-lg shadow-lg p-8 space-y-4">
            <h1 className="text-3xl font-bold font-serif text-center mb-4">{title}</h1>
            {children}
          </div>
        </main>
      </div>
    </>
  )
}

/** A refusal or a failure, said aloud by a screen reader when it appears. */
export function ErrorNote({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className="bg-error-light border border-error/20 text-error px-4 py-3 rounded">
      {children}
    </div>
  )
}

export const CONTACT = 'contact@karmyq.org'
export function ContactLink() {
  return <a href={`mailto:${CONTACT}`} className="text-primary hover:underline">{CONTACT}</a>
}
