import { useState } from 'react'
import Link from 'next/link'
import Head from 'next/head'
import { api } from '@/lib/api'
import { getErrorMessage } from '@/lib/errors'
import { setAuthSession } from '@/lib/session'
import AuthBrandHeader from '@/components/AuthBrandHeader'
import { useRouter } from 'next/router'

export function getLoginReturnPath(value: unknown): string {
  if (typeof value !== 'string' || !/^\/invite\/[^/\\?#\s\x00-\x1f\x7f]+$/.test(value)) return '/dashboard'
  try {
    const segment = decodeURIComponent(value.slice('/invite/'.length))
    if (!segment || segment === '.' || segment === '..' || /[/\\?#\s\x00-\x1f\x7f]/.test(segment)) return '/dashboard'
    return value
  } catch { return '/dashboard' }
}

export default function Login() {
  const router = useRouter()
  const [formData, setFormData] = useState({
    email: '',
    password: ''
  })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      const response = await api.post('/auth/login', formData)

      if (!response.data || !response.data.token || !response.data.user) {
        console.error('Invalid login response')
        setError('Invalid response from server')
        setLoading(false)
        return
      }

      setAuthSession(response.data)

      // Hard redirect so ProviderContext (and other auth-gated contexts) re-mount with the token in place
      window.location.href = getLoginReturnPath(router.query.returnTo)
    } catch (err: any) {
      console.error('Login failed', { status: err.response?.status })
      const errorMessage = getErrorMessage(err, 'Login failed')
      setError(errorMessage)
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <Head>
        <title>Login - Karmyq</title>
      </Head>
      <div className="min-h-screen bg-gradient-to-b from-primary-light to-surface-raised flex items-center justify-center px-4">
        <div className="max-w-md w-full">
          <AuthBrandHeader />
          <div className="bg-surface-raised rounded-lg shadow-lg p-8">
          <h1 className="text-3xl font-bold font-serif text-center mb-8">Login</h1>

          {error && (
            <div className="bg-error-light border border-error/20 text-error px-4 py-3 rounded mb-4">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-text mb-2">
                Email
              </label>
              <input
                type="email"
                required
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                className="input"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-text mb-2">
                Password
              </label>
              <input
                type="password"
                required
                value={formData.password}
                onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                className="input"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="btn-primary w-full"
            >
              {loading ? 'Logging in...' : 'Login'}
            </button>
          </form>

          <p className="text-center mt-4">
            <Link href="/forgot-password" className="text-primary hover:underline">
              Forgot your password?
            </Link>
          </p>

          <p className="text-center mt-6 text-text-muted">
            Don't have an account?{' '}
            <Link href="/register" className="text-primary hover:underline">
              Register
            </Link>
          </p>
          </div>
        </div>
      </div>
    </>
  )
}
