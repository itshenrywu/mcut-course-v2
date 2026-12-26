import { computed } from 'vue'
import { createInfoStore } from '@/lib/info-store'
import { formatExamDate, parseExamItem } from '@/lib/exam-format'

export * from '@/lib/exam-format'

const { data: exam_list, loading, loaded, load_error, load: loadExamList, pre_item, has_item, has_update, markSeen: markExamSeen } = createInfoStore('english-exam', {
	label: '英文段考考場',
	pre_key: 'mcv2-exam-id',
	parse: data => Array.isArray(data?.data) ? data.data.map(row => parseExamItem(row, data)) : [],
	empty: () => []
})

const exam_date = computed(() => formatExamDate(pre_item.value?.date, pre_item.value?.weekday))

export function useExamList() {
	return { exam_list, exam_date, loading, loaded, load_error, has_item, has_update, loadExamList, markExamSeen }
}
