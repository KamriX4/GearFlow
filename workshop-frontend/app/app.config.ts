export default defineAppConfig({
  ui: {
    colors: {
      primary: 'fire',
      neutral: 'neutral'
    },
    input: {
      defaultVariants: {
        variant: 'none'
      },
      slots: {
        base: 'rounded-lg border border-(--ui-border) bg-(--ui-bg) transition focus:border-primary! focus:ring-1! focus:ring-primary/10!'
      }
    },
    textarea: {
      defaultVariants: {
        variant: 'none'
      },
      slots: {
        base: 'rounded-lg border border-(--ui-border) bg-(--ui-bg) transition focus:border-primary! focus:ring-1! focus:ring-primary/10!'
      }
    },
    select: {
      defaultVariants: {
        variant: 'none'
      },
      slots: {
        base: 'rounded-lg border border-(--ui-border) bg-(--ui-bg) transition focus:border-primary! focus:ring-1! focus:ring-primary/10!'
      }
    }
  }
})
