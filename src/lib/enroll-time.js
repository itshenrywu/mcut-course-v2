import { computed } from 'vue'
import { createInfoStore } from '@/lib/info-store'
import { parseEnrollTimeItem } from '@/lib/enroll-time-format'
import { normalizeTermId } from '@/lib/term'

export * from '@/lib/enroll-time-format'

const { data: info, loading, loaded, load_error, load: loadEnrollTime, has_item, has_update, markSeen: markEnrollTimeSeen } = createInfoStore('enroll-time', {
	label: '選課時程',
	pre_key: 'mcv2-enroll-time-id',
	parse: data => ({
		list: Array.isArray(data?.data) ? data.data : [],
		term_list: Array.isArray(data?.term_list) ? data.term_list.map(normalizeTermId) : [],
		default_term_id: normalizeTermId(data?.default_term_id)
	}),
	empty: () => ({ list: [], term_list: [], default_term_id: '' })
})

const enroll_list = computed(() => info.value.list.map(parseEnrollTimeItem))
const enroll_term_list = computed(() => [...info.value.term_list].sort())
const enroll_default_term_id = computed(() => info.value.default_term_id)

export function useEnrollTime() {
	return { enroll_list, enroll_term_list, enroll_default_term_id, loading, loaded, load_error, has_item, has_update, loadEnrollTime, markEnrollTimeSeen }
}
