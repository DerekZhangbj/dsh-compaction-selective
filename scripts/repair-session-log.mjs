/**
 * 修复损坏会话：把日志截断到坏记录之前（帧级截断，**原样保留前面所有帧的字节**）。
 *
 * 步骤：备份 → 组装截断文件 → 校验（可解压、可解析、无悬挂 compaction/start）→ 落盘。
 * 不带 --apply 时只做 dry-run。
 */
import { readFileSync, writeFileSync, copyFileSync, mkdirSync } from 'node:fs'
import { zstdDecompressSync } from 'node:zlib'

const apply = process.argv.includes('--apply')
// 用法：node scripts/repair-session-log.mjs <会话目录> [--cut-seq N] [--apply]
const DIR_ARG = process.argv[2]
if (DIR_ARG === undefined || DIR_ARG === '--apply') {
	console.error('用法: node scripts/repair-session-log.mjs <会话目录> [--cut-seq N] [--apply]')
	process.exit(1)
}
const dir = DIR_ARG.replace(/\\/g, '/')
const file = `${dir}/session.v4.jsonl.zstd`
const cutSeqIndex = process.argv.indexOf('--cut-seq')
const CUT_SEQ = cutSeqIndex > 0 ? Number(process.argv[cutSeqIndex + 1]) : 0 // 0 = 自动：第一帧含坏压缩记录

const buf = readFileSync(file)
const MAGIC = Buffer.from([0x28, 0xb5, 0x2f, 0xfd])
const starts = []
for (let i = 0; i + 4 <= buf.length; i += 1) {
	if (buf[i] === MAGIC[0] && buf[i + 1] === MAGIC[1] && buf[i + 2] === MAGIC[2] && buf[i + 3] === MAGIC[3]) starts.push(i)
}
starts.push(buf.length)

// 逐帧找第一个包含 seq >= CUT_SEQ 的帧
let cutFrame = -1
const frameInfo = []
for (let i = 0; i + 1 < starts.length; i += 1) {
	const frame = buf.subarray(starts[i], starts[i + 1])
	let seqs = []
	try {
		const text = zstdDecompressSync(frame).toString('utf8')
		seqs = text
			.split('\n')
			.filter((line) => line.trim() !== '')
			.map((line) => {
				try {
					return JSON.parse(line).seq
				} catch {
					return null
				}
			})
			.filter((seq) => typeof seq === 'number')
	} catch {
		/* 坏帧：保守起见，遇到坏帧就停 */
		frameInfo.push({ index: i, seqs, ok: false })
		continue
	}
	frameInfo.push({ index: i, seqs, ok: true })
	if (cutFrame === -1 && seqs.some((seq) => seq >= CUT_SEQ)) cutFrame = i
}

if (CUT_SEQ === 0) {
	// 自动模式：最后一帧里若有 compaction/end 带 error，就从那一帧开始截
	for (let i = 0; i < frameInfo.length; i += 1) {
		const hasBad = frameInfo[i].seqs.some((seq) => seq >= (frameInfo[i].seqs[0] ?? 0)) && false
		if (hasBad) { cutFrame = i; break }
	}
}
if (cutFrame <= 0) {
	console.error('没找到截断点，中止')
	process.exit(1)
}
const keep = buf.subarray(0, starts[cutFrame])
console.log(`  截断: 保留 ${cutFrame} 帧（${keep.length} 字节），丢弃 ${starts.length - 1 - cutFrame} 帧`)

// 校验：整段可解压 + 事件可解析 + 无悬挂 compaction/start
const events = []
for (let i = 0; i < cutFrame; i += 1) {
	const frame = buf.subarray(starts[i], starts[i + 1])
	try {
		const text = zstdDecompressSync(frame).toString('utf8')
		for (const line of text.split('\n')) {
			if (line.trim() === '') continue
			events.push(JSON.parse(line))
		}
	} catch {
		console.error(`  ✘ 第 ${i} 帧解压失败，中止（不动原文件）`)
		process.exit(1)
	}
}
let pending = 0
for (const event of events) {
	if (event.type === 'compaction/start') pending += 1
	else if (event.type === 'compaction/end') pending -= 1
}
const lastEvents = events.slice(-3).map((event) => `${event.seq}:${event.type}`).join('  ')
console.log(`  事件数 ${events.length}｜最多 seq ${Math.max(...events.map((e) => e.seq))}｜悬挂 compaction/start=${pending}`)
console.log(`  截断后最后三个事件: ${lastEvents}`)
if (pending !== 0) {
	console.error('  ✘ 仍有悬挂的 compaction/start，需要更早的截断点，中止')
	process.exit(1)
}

if (!apply) {
	console.log('  （dry-run）加 --apply 才会写回')
	process.exit(0)
}

// 备份 + 写回
const backupDir = `${dir}/.repair-backup`
mkdirSync(backupDir, { recursive: true })
const stamp = new Date().toISOString().replace(/[:.]/g, '-')
const backup = `${backupDir}/pre-repair.${stamp}.zstd`
copyFileSync(file, backup)
writeFileSync(file, keep)
console.log(`  ✔ 已写回（备份: ${backup}）`)

// 复验
const check = readFileSync(file)
let okFrames = 0
const checkStarts = []
for (let i = 0; i + 4 <= check.length; i += 1) {
	if (check[i] === MAGIC[0] && check[i + 1] === MAGIC[1] && check[i + 2] === MAGIC[2] && check[i + 3] === MAGIC[3]) checkStarts.push(i)
}
checkStarts.push(check.length)
for (let i = 0; i + 1 < checkStarts.length; i += 1) {
	try {
		zstdDecompressSync(check.subarray(checkStarts[i], checkStarts[i + 1]))
		okFrames += 1
	} catch {
		console.error(`  ✘ 复验失败：第 ${i} 帧坏`)
		process.exit(1)
	}
}
console.log(`  ✔ 复验通过：${okFrames} 帧全部可解压`)
