/** Deck CSS at a stable URL so /p/* renders without lazy `/_nuxt/*` style chunks. */
export function useProposalStaticHead() {
  const config = useRuntimeConfig()
  const v = config.public.buildId || 'dev'
  useHead({
    link: [
      {
        rel: 'stylesheet',
        href: `/proposal-vma-deck.css?v=${encodeURIComponent(v)}`,
      },
    ],
  })
}