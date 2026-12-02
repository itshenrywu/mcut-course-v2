import { ref, computed } from 'vue'
import { isInTimeRange } from '@/lib/utils'
import { readJsonItem, writeJsonItem } from '@/lib/storage'

export const ANNOUNCEMENT_LABEL_CLASSES = {
	info: 'bg-sky-600 text-white',
	success: 'bg-emerald-600 text-white',
	warning: 'bg-amber-500 text-white',
	error: 'bg-red-600 text-white',
	DEFAULT: 'bg-color-6 text-white'
}

const announcement_list = ref(readList())
const dismissed_ids = ref(readDismissed())
const is_loaded = ref(false)

let load_promise = null
let last_load_at = 0

const current_announcement = computed(() => announcement_list.value.find(item => item?.display !== 'dialog' && isAnnouncementVisible(item)) || null)
// 等這次開站抓完才顯示, 不然已撤下的蓋板會先從 localStorage 閃出來
const current_dialog = computed(() => is_loaded.value && announcement_list.value.find(item => item?.display === 'dialog' && isAnnouncementVisible(item)) || null)

function readList() {
	return readJsonItem('mcv2-announcement', [], Array.isArray)
}

function saveList(list) {
	announcement_list.value = list
	writeJsonItem('mcv2-announcement', list)
}

function readDismissed() {
	return new Set(readJsonItem('mcv2-announcement-dismissed', [], Array.isArray))
}

function saveDismissed(ids) {
	dismissed_ids.value = ids
	writeJsonItem('mcv2-announcement-dismissed', [...ids])
}

function isAnnouncementVisible(item) {
	if (!item || !item.content || item.enable === false) return false
	if (!isInTimeRange(item)) return false
	return !dismissed_ids.value.has(item.id)
}

function dismissAnnouncement(item) {
	if (!item || !item.can_dismiss || item.id == null) return
	if (dismissed_ids.value.has(item.id)) return
	saveDismissed(new Set([...dismissed_ids.value, item.id]))
}

function pruneDismissed() {
	const ids = new Set(announcement_list.value.map(item => item.id))
	const next = new Set([...dismissed_ids.value].filter(id => ids.has(id)))
	if (next.size !== dismissed_ids.value.size) saveDismissed(next)
}

// 公告放在 s1 以外的 Cloudflare Pages, API 掛掉時才發得出去; 不走 fetchJson 是因為 X-Stage-Key 不該送到別的網域
async function fetchAnnouncement() {
	try {
		const response = await fetch('https://status.mcut-course.com/announcement.json')
		if (!response.ok) throw new Error(`下載公告失敗: ${response.status}`)
		const data = await response.json()
		saveList(Array.isArray(data?.announcement) ? data.announcement : [])
		pruneDismissed()
	} catch (error) {
		console.error(error)
	}
}

export function loadAnnouncement() {
	if (load_promise) return load_promise
	last_load_at = Date.now()
	load_promise = fetchAnnouncement().finally(() => {
		load_promise = null
		is_loaded.value = true
	})
	return load_promise
}

export function refreshAnnouncement() {
	if (Date.now() - last_load_at < 60 * 1000) return
	loadAnnouncement()
}

export function startAnnouncementRefresh() {
	function onVisibilityChange() {
		if (document.visibilityState === 'visible') refreshAnnouncement()
	}
	document.addEventListener('visibilitychange', onVisibilityChange)
	return () => document.removeEventListener('visibilitychange', onVisibilityChange)
}

export function useAnnouncement() {
	return { current_announcement, current_dialog, dismissAnnouncement }
}
