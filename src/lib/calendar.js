import { ref, computed, watch } from 'vue'
import { getCalendar } from '@/api/info'
import { pad, todayKey, formatMonthLabel, monthOffset, parseEvents } from '@/lib/calendar-format'
import { createLoader } from '@/lib/loader'

export * from '@/lib/calendar-format'

// 分類的顯示順序, key 為 API 的分類 key, 沒列到的排在最後
const CALENDAR_ORDER = ['school', 'club', 'pe']
// fetchMonth 已經連前後各一個月一起抓, 只要再暖外側的月份, 切到隔壁月就不必等網路
const PRELOAD_OFFSET = 2

function calendarOrder(key) {
	const index = CALENDAR_ORDER.indexOf(key)
	return index < 0 ? CALENDAR_ORDER.length : index
}

function sortCalendars(calendars) {
	return [...calendars].sort((a, b) => calendarOrder(a.key) - calendarOrder(b.key))
}

async function fetchMonth(year, month, options) {
	const [prev, current, next] = await Promise.all([
		getCalendar(...monthOffset(year, month, -1), options).catch(() => null),
		getCalendar(year, month, options),
		getCalendar(...monthOffset(year, month, 1), options).catch(() => null)
	])
	const seen = new Set()
	const list = []
	for (const rows of [prev?.data, current.data, next?.data]) {
		for (const row of rows || []) {
			const id = `${row.calendar}-${row.uid}-${row.start}`
			if (seen.has(id)) continue
			seen.add(id)
			list.push(row)
		}
	}
	return { calendars: sortCalendars(current.calendars || []), data: list }
}

// 只是把資料暖進 api 快取, 不接結果也不強制重抓, 失敗就當作沒預載
function preloadMonths(year, month) {
	for (const delta of [-PRELOAD_OFFSET, PRELOAD_OFFSET]) {
		const [target_year, target_month] = monthOffset(year, month, delta)
		getCalendar(target_year, target_month).catch(() => {})
	}
}

export function useCalendarMonth() {
	const today = todayKey()
	const year = ref(Number(today.slice(0, 4)))
	const month = ref(Number(today.slice(5, 7)))

	const { data, loading, loaded, load_error, load } = createLoader(fetchMonth, () => ({ calendars: [], data: [] }))

	const calendars = computed(() => data.value.calendars)
	const events = computed(() => parseEvents(data.value.data))
	const month_key = computed(() => `${year.value}-${pad(month.value)}`)
	const month_label = computed(() => formatMonthLabel(year.value, month.value))
	const is_current_month = computed(() => month_key.value === today.slice(0, 7))

	// 預載要等當月載完才發, 避免搶頻寬; 期間使用者又換月或載入失敗就不預載
	async function loadMonth(options = {}) {
		const target_year = year.value
		const target_month = month.value
		await load(target_year, target_month, options)
		if (load_error.value || year.value !== target_year || month.value !== target_month) return
		preloadMonths(target_year, target_month)
	}

	function goMonth(delta) {
		const [next_year, next_month] = monthOffset(year.value, month.value, delta)
		year.value = next_year
		month.value = next_month
	}

	function goToday() {
		year.value = Number(today.slice(0, 4))
		month.value = Number(today.slice(5, 7))
	}

	watch(month_key, () => loadMonth())

	return { today, year, month, month_key, month_label, is_current_month, calendars, events, loading, loaded, load_error, loadMonth, goMonth, goToday }
}
