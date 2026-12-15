import { getAdminPb, adminAuth, getUserIdFromRequest } from '~/server/utils/pbServer'
import { escPbFilterId } from '~/server/utils/workspace'
import { throwEmailMarketingAssetsSetupError, type EmailMarketingAssetRow } from '~/server/utils/emailMarketingAssets'
import { toEmailAssetDto } from '~/server/utils/emailMarketingAssetCreate'

export default defineEventHandler(async (event) => {
  const userId = await getUserIdFromRequest(event)
  if (!userId) throw createError({ statusCode: 401, message: 'Unauthorized' })

  const pb = getAdminPb()
  await adminAuth(pb)

  const escId = escPbFilterId(userId)
  let rows: EmailMarketingAssetRow[] = []
  try {
    rows = await pb.collection('email_marketing_assets').getFullList<EmailMarketingAssetRow>({
      filter: `created_by = "${escId}"`,
      sort: '-created',
    })
  } catch (e) {
    throwEmailMarketingAssetsSetupError(e)
  }

  const config = useRuntimeConfig()
  const appUrl = String(config.public?.appUrl || config.appUrl || 'http://localhost:3000').replace(/\/+$/, '')

  return {
    assets: rows.map((r) => toEmailAssetDto(r, appUrl)),
  }
})