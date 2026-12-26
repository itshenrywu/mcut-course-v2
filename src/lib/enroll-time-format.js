import { parseRowFields } from './utils.js'
import { isSummerTerm } from './term-format.js'

// 選課時程每列的欄位順序
const ENROLL_TIME_FIELDS = ['name', 'term_id', 'first_enroll', 'add_drop']

// 四技日間部選課學分上下限: [年級, 上學期下限, 上學期上限, 下學期下限, 下學期上限, 暑修上限] (暑修沒有下限)
export const CREDIT_LIMITS = [
	['一年級', 16, 27, 16, 27, 10],
	['二年級', 16, 27, 16, 27, 10],
	['三年級', 9, 27, 9, 32, 10],
	['四年級', 9, 27, 9, 27, 15]
]

export function parseEnrollTimeItem(row) {
	const item = parseRowFields(row, ENROLL_TIME_FIELDS)
	item.announced = Boolean(item.first_enroll || item.add_drop)
	const limit = findCreditLimit(item.name, item.term_id)
	item.credit_min = limit ? `${limit[0]} 學分` : ''
	item.credit_max = limit ? `${limit[1]} 學分` : ''
	return item
}

function findCreditLimit(name, term_id) {
	const term = Number((term_id || '').split('-')[1])
	if (!term) return null
	const row = CREDIT_LIMITS.find(row => name.includes(row[0]))
	if (!row) return null
	if (isSummerTerm(term)) return ['', row[5]]
	return term === 1 ? [row[1], row[2]] : [row[3], row[4]]
}
