import type PocketBase from 'pocketbase'

async function getAgencyCollectionId(pb: PocketBase): Promise<string> {
  const list = await pb.collections.getFullList()
  const col = list.find((c: { name?: string }) => c.name === 'agency') as { id: string } | undefined
  return col?.id ?? 'agency'
}

export type AgencyLogoFileRef = {
  recordId: string
  filename: string
}

export async function getAgencyLogoFileRef(pb: PocketBase): Promise<AgencyLogoFileRef | null> {
  let record: { id: string; logo?: string | string[] } | undefined
  try {
    const list = await pb.collection('agency').getFullList<{ id: string; logo?: string | string[] }>({ limit: 1 })
    record = list[0]
  } catch {
    return null
  }
  if (!record?.id) return null
  const logo = record.logo
  const filename =
    typeof logo === 'string' ? logo : Array.isArray(logo) && logo.length > 0 ? String(logo[0] || '') : ''
  if (!filename.trim()) return null
  return { recordId: record.id, filename: filename.trim() }
}

export async function fetchAgencyLogoBytes(
  pb: PocketBase,
): Promise<{ buffer: ArrayBuffer; contentType: string } | null> {
  const ref = await getAgencyLogoFileRef(pb)
  if (!ref) return null

  const config = useRuntimeConfig()
  const internalUrl = ((config.pbUrl as string) || '').replace(/\/+$/, '')
  const publicPbUrl = ((config.public?.pocketbaseUrl as string) || internalUrl || '').replace(/\/+$/, '')
  const authHeader = { Authorization: `Bearer ${pb.authStore.token}` }
  const collectionId = await getAgencyCollectionId(pb)
  const filePath = `/api/files/${collectionId}/${ref.recordId}/${encodeURIComponent(ref.filename)}`

  const basesToTry = internalUrl ? [internalUrl] : []
  if (publicPbUrl && publicPbUrl !== internalUrl) basesToTry.push(publicPbUrl)

  for (const base of basesToTry) {
    try {
      const res = await fetch(`${base}${filePath}`, { headers: authHeader })
      if (!res.ok) continue
      const buffer = await res.arrayBuffer()
      if (buffer.byteLength < 50) continue
      const contentType = (res.headers.get('content-type') || 'image/png').split(';')[0].trim()
      return { buffer, contentType }
    } catch {
      // try next base
    }
  }
  return null
}

export function proposalPublicLogoUrl(appUrl: string, publicToken: string): string {
  const base = appUrl.replace(/\/+$/, '')
  const tok = publicToken.trim()
  return `${base}/api/proposals/public/${encodeURIComponent(tok)}/logo`
}

export async function applyPublicProposalLogoUrl(
  pb: PocketBase,
  branding: Record<string, unknown>,
  appUrl: string,
  publicToken: string,
): Promise<Record<string, unknown>> {
  const ref = await getAgencyLogoFileRef(pb)
  if (!ref || !publicToken.trim()) return branding
  return {
    ...branding,
    logo_url: proposalPublicLogoUrl(appUrl, publicToken),
  }
}