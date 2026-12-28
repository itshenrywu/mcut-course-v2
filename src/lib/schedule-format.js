import { parseRowFields } from './utils.js'
import { FULL_WEEKDAY_LABELS } from './course-format.js'

// 教學進度表每列的欄位順序
const SCHEDULE_FIELDS = ['date', 'start_section', 'end_section', 'hour', 'teacher', 'progress', 'homework', 'content', 'remark']

const CONTENT_FIELDS = ['progress', 'homework', 'content', 'remark']

function isPlaceholder(text) {
	const key = text.normalize('NFKC').toLowerCase().replace(/[\p{P}\s]/gu, '')
	return ['', '無', 'na', 'none', 'no', 'x', '0'].includes(key)
}

function formatScheduleDate({ date, start_section, end_section }) {
	// 107 學年以前的舊版進度表日期格式不一 (1.24, 9/22...) 且沒有節次, 原樣顯示
	if (!/^\d{4}\/\d{1,2}\/\d{1,2}$/.test(date)) return { date_text: date, section_text: '' }
	const [year, month, day] = date.split('/').map(Number)
	const weekday = new Date(year, month - 1, day).getDay()
	const date_text = `${month}/${day} (${FULL_WEEKDAY_LABELS[weekday]})`
	const section_text = [...new Set([start_section, end_section])].filter(Boolean).join('~')
	return { date_text, section_text }
}

function parseScheduleRow(row) {
	const item = parseRowFields(row, SCHEDULE_FIELDS)
	for (const field of CONTENT_FIELDS) {
		if (isPlaceholder(item[field])) item[field] = ''
	}
	if (item.content === item.progress) item.content = ''
	const { date_text, section_text } = formatScheduleDate(item)
	return {
		...item,
		date_text,
		sections: section_text ? [section_text] : [],
		teachers: item.teacher ? [item.teacher] : []
	}
}

function isSameLesson(a, b) {
	return !!a.date && a.date === b.date && CONTENT_FIELDS.every(field => a[field] === b[field])
}

// 同一天會因為跨午休或多位老師合授而拆成好幾列, 內容完全相同時併成一列
export function parseSchedule(rows) {
	const list = []
	for (const row of rows) {
		const item = parseScheduleRow(row)
		const prev = list.at(-1)
		if (prev && isSameLesson(prev, item)) {
			prev.sections = [...new Set([...prev.sections, ...item.sections])]
			prev.teachers = [...new Set([...prev.teachers, ...item.teachers])]
			continue
		}
		list.push(item)
	}
	return list
}
