#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'

const ROOT_DIR = path.resolve('designer-web/src')

function walk(dir, fileList = []) {
  const files = fs.readdirSync(dir)
  for (const file of files) {
    const fullPath = path.join(dir, file)
    const stat = fs.statSync(fullPath)
    if (stat.isDirectory()) {
      if (file !== 'node_modules' && file !== 'dist') walk(fullPath, fileList)
    } else if (file.endsWith('.tsx') || file.endsWith('.ts')) {
      fileList.push(fullPath)
    }
  }
  return fileList
}

const allFiles = walk(ROOT_DIR)
const stats = {
  totalFiles: allFiles.length,
  over500Lines: [],
  rawHtmlControls: [],
  arbitraryClasses: [],
}

const arbitraryClassRegex = /(text|p|px|py|m|mx|my|gap|w|h|rounded)-\[[^\]]+\]/g
const rawControlRegex = /<input\b|<select\b/g

for (const file of allFiles) {
  const relPath = path.relative(process.cwd(), file)
  const content = fs.readFileSync(file, 'utf8')
  const lines = content.split('\n').filter((l) => l.trim() && !l.trim().startsWith('//')).length

  if (lines > 500) {
    stats.over500Lines.push({ file: relPath, lines })
  }

  if (!file.includes('/common/components/ui/')) {
    const rawMatches = content.match(rawControlRegex)
    if (rawMatches) {
      stats.rawHtmlControls.push({ file: relPath, count: rawMatches.length })
    }
    const arbitraryMatches = content.match(arbitraryClassRegex)
    if (arbitraryMatches) {
      stats.arbitraryClasses.push({ file: relPath, count: arbitraryMatches.length })
    }
  }
}

const issuesCount = stats.over500Lines.length + stats.rawHtmlControls.length + stats.arbitraryClasses.length
const cleanFiles = stats.totalFiles - Math.min(stats.totalFiles, stats.over500Lines.length + stats.rawHtmlControls.length + stats.arbitraryClasses.length)
const score = Math.max(0, Math.round((cleanFiles / stats.totalFiles) * 100))

console.log('\n==================================================')
console.log('       FINE DESIGNER - UI / DESIGN SYSTEM AUDIT   ')
console.log('==================================================')
console.log(`- Total Files Scanned     : ${stats.totalFiles}`)
console.log(`- Files > 500 lines       : ${stats.over500Lines.length}`)
console.log(`- Files with Raw Controls : ${stats.rawHtmlControls.length}`)
console.log(`- Files with Arbitrary [N]: ${stats.arbitraryClasses.length}`)
console.log(`- System Compliance Score : ${score}%`)
console.log('==================================================\n')

if (stats.over500Lines.length > 0) {
  console.log('Top Oversized Files (>500 lines):')
  stats.over500Lines.slice(0, 5).forEach((item) => console.log(`  * ${item.file} (${item.lines} lines)`))
  console.log('')
}

if (stats.rawHtmlControls.length > 0) {
  console.log('Top Files with Raw <input>/<select>:')
  stats.rawHtmlControls.slice(0, 5).forEach((item) => console.log(`  * ${item.file} (${item.count} controls)`))
  console.log('')
}
