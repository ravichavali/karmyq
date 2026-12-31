import { useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/router'
import Head from 'next/head'
import Link from 'next/link'
import { communityService } from '@/lib/api'
import { changeMembership, SIGN_IN_CHANGED } from '@/lib/session'
import { DEFAULT_KARMA_DECAY_DAYS, DEFAULT_BOND_FADE_DAYS } from '@/lib/decay-settings'
import Layout from '@/components/Layout'
import dynamic from 'next/dynamic'

const CommunityConfigEditor = dynamic(() => import('@/components/CommunityConfigEditor'), {
  loading: () => <div className="card p-6 text-center text-text-muted animate-pulse">Loading editor...</div>,
  ssr: false,
})
import JoinRuleFields from '@/components/community/JoinRuleFields'
import { CAP_ERROR, DEFAULT_JOIN_RULE, isSupportedCap, type JoinRule } from '@/lib/admission'
import CommunityTrustQuestionnaire from '@/components/CommunityTrustQuestionnaire'
import { CommunityConfig, ConfigTemplate } from '@/types/community-config'


const CATEGORIES = [
  'Neighborhood',
  'Professional',
  'Hobby',
  'Faith-based',
  'Educational',
  'Health & Wellness',
  'Environmental',
  'Social Justice',
  'Arts & Culture',
  'Other'
]

type Step = 'basic' | 'questionnaire' | 'config' | 'review'

/** What a founder starts from. The join rule and cap are asked for on their own: they belong to the community. */
type StartingConfig = Omit<CommunityConfig, 'join_approval_required' | 'member_cap'>
const DEFAULT_CONFIG: StartingConfig = {
  visibility_mode: 'public',
  enabled_request_types: [
    { name: 'generic', description: 'Any help that doesn\'t fit other categories', karma_multiplier: 1.0 },
    { name: 'ride', description: 'Need a ride to a specific destination', karma_multiplier: 1.2 },
    { name: 'service', description: 'Professional services, repairs, tutoring', karma_multiplier: 1.0 },
    { name: 'event', description: 'Volunteers for community events', karma_multiplier: 1.0 },
    { name: 'borrow', description: 'Temporarily borrow tools or equipment', karma_multiplier: 0.8 },
  ],
  karma_split_helper: 60,
  karma_split_requestor: 40,
  karma_decay_half_life_days: DEFAULT_KARMA_DECAY_DAYS,
  trust_depth_weight: 0.6,
  trust_breadth_weight: 0.4,
  trust_decay_half_life_days: DEFAULT_BOND_FADE_DAYS,
  min_interactions_for_trust: 1,
}

export default function NewCommunityPage() {
  const router = useRouter()
  const { template: templateId } = router.query

  const onPage = useRef(false)
  useEffect(() => {
    onPage.current = true
    return () => { onPage.current = false }
  }, [])

  const [step, setStep] = useState<Step>('basic')
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    location: '',
    category: '',
    community_type: 'mutual_aid' as 'mutual_aid' | 'group',
  })
  const [selectedTemplate, setSelectedTemplate] = useState<ConfigTemplate | null>(null)
  const [customConfig, setCustomConfig] = useState<StartingConfig>(DEFAULT_CONFIG)
  const [joinRule, setJoinRule] = useState<JoinRule>(DEFAULT_JOIN_RULE)
  const [configErrors, setConfigErrors] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(false)
  const [templateLoading, setTemplateLoading] = useState(false)
  const [error, setError] = useState('')

  /** A template or the questionnaire suggests settings: they replace the ones on screen, and the founder can still change them. */
  const suggest = ({ join_approval_required, member_cap, ...settings }: Partial<CommunityConfig>) => {
    setCustomConfig((config) => ({ ...config, ...settings }))
    setJoinRule((rule) => ({
      join_approval_required: join_approval_required ?? rule.join_approval_required,
      member_cap: member_cap ?? rule.member_cap,
    }))
  }

  const startOver = () => {
    setSelectedTemplate(null)
    setCustomConfig(DEFAULT_CONFIG)
    setJoinRule(DEFAULT_JOIN_RULE)
    setConfigErrors({})
  }

  // Fetch template if specified in URL
  useEffect(() => {
    if (!templateId || typeof templateId !== 'string') return
    let current = true // another template, or none, may be asked for before this one arrives
    const fetchTemplate = async () => {
      startOver()
      try {
        setTemplateLoading(true)
        const response = await communityService.getConfigTemplates()
        if (!current) return
        const template = (response.data?.templates ?? []).find((t: ConfigTemplate) => t.id === templateId)
        if (!template) return setError('That template could not be found, so these are the usual starting settings.')
        setSelectedTemplate(template)
        suggest(template.full_config ?? {})
      } catch (err) {
        if (!current) return
        console.error('Error fetching template', { error: err instanceof Error ? err.message : String(err) })
        setError('That template could not be loaded, so these are the usual starting settings.')
      } finally {
        if (current) setTemplateLoading(false)
      }
    }
    fetchTemplate()
    return () => {
      current = false
      setTemplateLoading(false)
    }
  }, [templateId])

  const validateConfig = (config: StartingConfig): Record<string, string> => {
    const errors: Record<string, string> = {}

    // Trust weights must sum to 1.0
    const weightSum = config.trust_depth_weight + config.trust_breadth_weight
    if (Math.abs(weightSum - 1.0) > 0.01) {
      errors.trust_weights = `Weights sum to ${weightSum.toFixed(2)}, must equal 1.0`
    }

    // Request type names must be unique
    const names = config.enabled_request_types.map(t => t.name)
    if (new Set(names).size !== names.length) {
      errors.request_types = 'Request type names must be unique'
    }

    // Validate request type format
    config.enabled_request_types.forEach((type, index) => {
      if (!/^[a-z_]+$/.test(type.name)) {
        errors[`enabled_request_types[${index}].name`] = 'Use lowercase_underscore format'
      }
    })

    return errors
  }

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    setError('')

    const user = JSON.parse(localStorage.getItem('user') || '{}')
    if (!user.id) {
      router.push('/login')
      return
    }

    if (formData.name.length < 3) {
      setError('Community name must be at least 3 characters')
      return
    }

    const errors = validateConfig(customConfig)
    if (!isSupportedCap(joinRule.member_cap)) errors.member_cap = CAP_ERROR
    if (Object.keys(errors).length > 0) {
      setConfigErrors(errors)
      setError('Please fix configuration errors before creating')
      return
    }

    try {
      setLoading(true)
      const createData: any = {
        name: formData.name,
        description: formData.description,
        location: formData.location,
        category: formData.category,
        creator_id: user.id,
        max_members: joinRule.member_cap,
        access_type: joinRule.join_approval_required ? 'private' : 'public',
        community_type: formData.community_type,
        // The configuration's copies of the join rule and cap come from the same two controls.
        config: {
          ...(selectedTemplate ? { template_id: selectedTemplate.id } : {}),
          custom_config: { ...customConfig, ...joinRule },
        },
      }

      // Keeps the refreshed token, which prevents 403 errors when accessing the new community
      const change = await changeMembership(user.id, () => communityService.createCommunity(createData))
      // Another sign-in is not taken to it, and neither is someone who has gone elsewhere meanwhile (Sprint 162).
      if (!change.current) return setError(SIGN_IN_CHANGED)
      if (onPage.current) router.push(`/communities/${change.response.data.community.id}`)
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to create community')
    } finally {
      setLoading(false)
    }
  }

  if (templateLoading) {
    return (
      <Layout title="Create New Community">
        <div className="text-center py-12">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto"></div>
          <p className="mt-4 text-text-muted">Loading template...</p>
        </div>
      </Layout>
    )
  }

  return (
    <>
      <Head>
        <title>Create Community - Karmyq</title>
      </Head>
      <Layout title="Create New Community">
        <div className="container mx-auto px-4 py-8">
          <div className="max-w-4xl mx-auto">
            {/* Step Indicator */}
            <div className="mb-6">
              <div className="flex items-center justify-center space-x-4">
                <div className={`flex items-center ${step === 'basic' ? 'text-primary' : 'text-text-subtle'}`}>
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center font-semibold ${step === 'basic' ? 'bg-primary text-white' : 'bg-gray-200'}`}>
                    1
                  </div>
                  <span className="ml-2 font-medium">Basic Info</span>
                </div>
                <div className="w-12 h-0.5 bg-gray-300"></div>
                <div className={`flex items-center ${step === 'questionnaire' ? 'text-primary' : 'text-text-subtle'}`}>
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center font-semibold ${step === 'questionnaire' ? 'bg-primary text-white' : 'bg-gray-200'}`}>
                    2
                  </div>
                  <span className="ml-2 font-medium">Trust Model</span>
                </div>
                <div className="w-12 h-0.5 bg-gray-300"></div>
                <div className={`flex items-center ${step === 'config' ? 'text-primary' : 'text-text-subtle'}`}>
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center font-semibold ${step === 'config' ? 'bg-primary text-white' : 'bg-gray-200'}`}>
                    3
                  </div>
                  <span className="ml-2 font-medium">Review & Customize</span>
                </div>
              </div>
            </div>

            {/* Template Info Banner */}
            {selectedTemplate && (
              <div className="bg-primary-light border border-primary-medium rounded-lg p-4 mb-6">
                <div className="flex justify-between items-start">
                  <div>
                    <h3 className="font-semibold text-primary-dark">Using Template: {selectedTemplate.name}</h3>
                    <p className="text-sm text-primary-dark mt-1">{selectedTemplate.description}</p>
                  </div>
                  <button
                    onClick={() => {
                      startOver()
                      router.replace('/communities/new', undefined, { shallow: true })
                    }}
                    className="text-primary hover:text-primary-dark text-sm font-medium"
                  >
                    Remove Template
                  </button>
                </div>
              </div>
            )}

            <div className="bg-surface-raised rounded-lg shadow-md p-8">
              {error && (
                <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-4">
                  {error}
                </div>
              )}

              {/* Step 1: Basic Info */}
              {step === 'basic' && (
                <form onSubmit={(e) => {
                  e.preventDefault()
                  // Templates already have values set — skip to config. Otherwise, show questionnaire.
                  setStep(selectedTemplate ? 'config' : 'questionnaire')
                }} className="space-y-6">
                  <p className="text-sm text-text-muted mb-6">
                    Set up your community's basic details.{' '}
                    <Link href="/communities/config-templates" className="text-primary hover:text-primary-dark underline">
                      Browse templates
                    </Link>{' '}
                    to see how other communities configure karma and trust.
                  </p>
                  {!selectedTemplate && (
                    <div className="bg-surface border border-border rounded-lg p-4 mb-6">
                      <p className="text-sm text-text-muted mb-2">
                        Want to start with a pre-configured template?
                      </p>
                      <Link
                        href="/communities/config-templates"
                        className="text-primary hover:text-primary-dark font-medium text-sm"
                      >
                        Browse Configuration Templates →
                      </Link>
                    </div>
                  )}

                  <div>
                    <label htmlFor="name" className="block text-sm font-medium text-text-muted mb-2">
                      Community Name *
                    </label>
                    <input
                      type="text"
                      id="name"
                      name="name"
                      required
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      className="w-full px-4 py-2 border border-border rounded focus:ring-2 focus:ring-primary focus:border-transparent"
                      placeholder="e.g., Downtown Neighbors"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-text-muted mb-2">
                      Community Type
                    </label>
                    <div className="grid grid-cols-2 gap-3">
                      <label className={`flex items-start p-3 border rounded cursor-pointer ${formData.community_type === 'mutual_aid' ? 'border-primary bg-primary-light' : 'border-border hover:border-primary'}`}>
                        <input
                          type="radio"
                          name="community_type"
                          value="mutual_aid"
                          checked={formData.community_type === 'mutual_aid'}
                          onChange={() => setFormData({ ...formData, community_type: 'mutual_aid' })}
                          className="mt-0.5 mr-2"
                        />
                        <div>
                          <div className="font-medium text-sm text-text">Mutual Aid</div>
                          <div className="text-xs text-text-muted mt-0.5">Help neighbors with everyday requests</div>
                        </div>
                      </label>
                      <label className={`flex items-start p-3 border rounded cursor-pointer ${formData.community_type === 'group' ? 'border-primary bg-primary-light' : 'border-border hover:border-primary'}`}>
                        <input
                          type="radio"
                          name="community_type"
                          value="group"
                          checked={formData.community_type === 'group'}
                          onChange={() => setFormData({ ...formData, community_type: 'group' })}
                          className="mt-0.5 mr-2"
                        />
                        <div>
                          <div className="font-medium text-sm text-text">Group</div>
                          <div className="text-xs text-text-muted mt-0.5">Coordinate activities, events, and meetups</div>
                        </div>
                      </label>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="description" className="block text-sm font-medium text-text-muted mb-2">
                      Description
                    </label>
                    <textarea
                      id="description"
                      name="description"
                      value={formData.description}
                      onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                      className="w-full px-4 py-2 border border-border rounded focus:ring-2 focus:ring-primary focus:border-transparent"
                      rows={4}
                      placeholder="Describe what your community is about..."
                    />
                  </div>

                  <div className="grid md:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="location" className="block text-sm font-medium text-text-muted mb-2">
                        Location
                      </label>
                      <input
                        type="text"
                        id="location"
                        name="location"
                        value={formData.location}
                        onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                        className="w-full px-4 py-2 border border-border rounded focus:ring-2 focus:ring-primary focus:border-transparent"
                        placeholder="e.g., Seattle, WA"
                      />
                    </div>

                    <div>
                      <label htmlFor="category" className="block text-sm font-medium text-text-muted mb-2">
                        Category
                      </label>
                      <select
                        id="category"
                        value={formData.category}
                        onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                        className="w-full px-4 py-2 border border-border rounded focus:ring-2 focus:ring-primary focus:border-transparent"
                      >
                        <option value="">Select a category...</option>
                        {CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>{cat}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="flex gap-4">
                    <button
                      type="submit"
                      disabled={loading}
                      className="flex-1 px-6 py-3 bg-primary text-white rounded hover:bg-primary-dark disabled:bg-gray-400 font-semibold"
                    >
                      Next: Configure Community Settings
                    </button>
                    <Link
                      href="/communities"
                      className="px-6 py-3 bg-gray-200 text-text-muted rounded hover:bg-gray-300 font-semibold text-center"
                    >
                      Cancel
                    </Link>
                  </div>
                </form>
              )}

              {/* Step 2: Questionnaire */}
              {step === 'questionnaire' && (
                <CommunityTrustQuestionnaire
                  mode="create"
                  onComplete={(inferred) => {
                    suggest(inferred)
                    setStep('config')
                  }}
                  onBack={() => setStep('basic')}
                />
              )}

              {/* Step 3: Configuration */}
              {step === 'config' && (
                <div className="space-y-6">
                  <div>
                    <h2 className="text-xl font-bold text-text mb-2">Review & Customize (Optional)</h2>
                    <p className="text-text-muted mb-4">
                      {selectedTemplate ? 'These settings come from your template.' : 'Your answers have set these.'} You can
                      change them below or skip straight to creating your community.
                    </p>
                  </div>

                  <JoinRuleFields
                    value={joinRule}
                    onChange={(change) => {
                      setJoinRule((rule) => ({ ...rule, ...change }))
                      setConfigErrors(({ member_cap, ...others }) => others)
                    }}
                    capError={configErrors.member_cap}
                  />

                  <CommunityConfigEditor
                    config={customConfig}
                    onChange={setCustomConfig}
                    errors={configErrors}
                  />

                  <div className="flex gap-4 pt-4 border-t">
                    <button
                      onClick={() => setStep(selectedTemplate ? 'basic' : 'questionnaire')}
                      className="px-6 py-3 bg-gray-200 text-text-muted rounded hover:bg-gray-300 font-semibold"
                    >
                      ← Back
                    </button>
                    <button
                      onClick={() => handleSubmit()}
                      disabled={loading}
                      className="px-6 py-3 bg-gray-200 text-text-muted rounded hover:bg-gray-300 font-semibold"
                    >
                      Skip & Create
                    </button>
                    <button
                      onClick={() => handleSubmit()}
                      disabled={loading}
                      className="flex-1 px-6 py-3 bg-primary text-white rounded hover:bg-primary-dark disabled:bg-gray-400 font-semibold"
                    >
                      {loading ? 'Creating Community...' : 'Create Community'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </Layout>
    </>
  )
}
