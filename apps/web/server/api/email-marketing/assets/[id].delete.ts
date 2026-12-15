import { getRouterParam } from 'h3'
import { getAdminPb, adminAuth, getUserIdFromRequest } from '~/server/utils/pbServer'
import { throwEmailMarketingAssetsSetupError } from '~/server/utils/emailMarketingAssets'

export default defineEventHandler(async (event) => {
  if (getMethod(event) !== 'DELETE') throw createError({ statusCode: 405, message: 'Method Not Allowed' })

  const userId = await getUserIdFromRequest(event)
  if (!userId) throw createError({ statusCode: 401, message: 'Unauthorized' })

  const id = getRouterParam(event, 'id')?.trim()
  if (!id) throw createError({ statusCode: 400, message: 'Missing id' })

  const pb = getAdminPb()
  await adminAuth(pb)

  let row: { created_by: string }
  try {
    row = await pb.collection('email_marketing_assets').getOne(id)
  } catch (e) {
    throwEmailMarketingAssetsSetupError(e)
  }
  if (row.created_by !== userId) {
    throw createError({ statusCode: 404, message: 'Asset not found' })
  }

  try {
    await pb.collection('email_marketing_assets').delete(id)
  } catch (e) {
    throwEmailMarketingAssetsSetupError(e)
  }

  return { ok: true }
})