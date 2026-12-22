import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const lees = (pad) => readFileSync(new URL(pad, import.meta.url), 'utf8')

test('op de telefoon staat de export vooraan in een laag vak en blijven open paletten laag', () => {
  const css = lees('../public/editor.css').replace(/\r/g, '')
  const begin = css.indexOf('@media (max-width: 899px) {\n  .lint__paneel:has(#export)')
  assert.ok(begin >= 0, 'het blok voor de telefoon ontbreekt')
  const blok = css.slice(begin)
  assert.match(blok, /\.lint__paneel:has\(#export\) \{ flex-direction: column;[^}]*max-height: 240px/)
  assert.match(blok, /:has\(> #export\) \{ order: -1; \}/)
  assert.match(blok, /#paletten > #aanduidingen \{ max-height: 30vh; overflow-y: auto; \}/)
})

test('de link #export kiest het tabblad met de export', () => {
  const lint = lees('../public/js/views/lint.js')
  assert.match(lint, /location\.hash === '#export'\) selecteer\(tabbladen\.findIndex\(\(tab\) => tab\.vlakken\.includes\('export'\)\)\)/)
  assert.match(lint, /addEventListener\('hashchange', naarExport\)/)
})
