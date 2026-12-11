import { defineConfig } from 'vite'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import dts from 'vite-plugin-dts'
import { engineEntryAliases } from '@gwenjs/vite'

const __dirname = dirname(fileURLToPath(import.meta.url))

// The #gwen/<x> engine entries resolve to their core module in the build. The dts plugin would
// turn that bare specifier into a relative path ("../@gwenjs/core"), so it skips these aliases and
// the emitted declarations name the core module instead.
const engineEntries = engineEntryAliases()

function coreSpecifiers(content: string): string {
  return content.replace(/(["'])(#gwen\/[^"']+)\1/g, (text, quote: string, id: string) => {
    const row = engineEntries.find(({ find }) => find.test(id))
    return row ? `${quote}${row.replacement}${quote}` : text
  })
}

export default defineConfig({
  plugins: [
    dts({
      include: ['src'],
      outDir: 'dist',
      rollupTypes: false,
      clearPureImport: false,
      aliasesExclude: engineEntries.map(({ find }) => find),
      beforeWriteFile: (filePath, content) => ({ filePath, content: coreSpecifiers(content) }),
    }),
  ],
  resolve: { alias: engineEntryAliases() },
  build: {
    lib: {
      entry: {
        index: resolve(__dirname, 'src/index.ts'),
        module: resolve(__dirname, 'src/module.ts'),
        extension: resolve(__dirname, 'src/extension.ts'),
      },
      formats: ['es'],
    },
    rollupOptions: {
      external: [
        '@gwenjs/core',
        '@gwenjs/kit',
        /^@gwenjs\/.*/,
      ],
    },
  },
})
