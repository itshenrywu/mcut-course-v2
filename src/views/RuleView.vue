<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ChevronDown, ChevronsDownUp, ChevronsUpDown, Copy, FileDown, Mail, Phone, SearchX, Star } from '@lucide/vue'
import { findRule, findDept, hasRuleSelection, ruleRoutePath, ruleDisplayName, splitRuleName, sortRuleCourses, useRuleList, useRuleDetail, useEnrollCourses, CROSS_DEPT_BADGE_CLASS, DEFAULT_ID } from '@/lib/rule'
import { conflictingCourses, favoriteCourseId } from '@/lib/course'
import { formatTermLabel, useSelectedTerm } from '@/lib/term'
import { useEnrollTime } from '@/lib/enroll-time'
import { useFavorite } from '@/lib/favorite'
import { useRuleFavorite, resyncRuleFavorite, countRuleFavorites, RULE_FAVORITE_MAX } from '@/lib/rule-favorite'
import { useLocalRef } from '@/lib/storage'
import { schoolTel, spaceText } from '@/lib/utils'
import { rulePageMeta, NOT_FOUND_META } from '@/config/page-meta'
import { setPageMeta } from '@/lib/meta'
import { sendPageView } from '@/lib/analytics'
import LoadingOverlay from '@/components/LoadingOverlay.vue'
import InlineLoading from '@/components/InlineLoading.vue'
import LoadError from '@/components/LoadError.vue'
import StateBlock from '@/components/StateBlock.vue'
import RuleFilter from '@/components/RuleFilter.vue'
import FilterSidebar from '@/components/FilterSidebar.vue'
import FilterSummary from '@/components/FilterSummary.vue'
import RuleCategoryList from '@/components/RuleCategoryList.vue'
import SectionCard from '@/components/SectionCard.vue'
import HintList from '@/components/HintList.vue'
import SponsorAd from '@/components/SponsorAd.vue'
import RemarkText from '@/components/RemarkText.vue'
import CourseRow from '@/components/CourseRow.vue'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import CourseListDialog from '@/components/CourseListDialog.vue'
import { toast } from '@/components/ui/sonner'

// 入學系所名稱包含這些文字時, 不顯示須任選學分學程的說明
const NO_PROGRAM_DEPT_KEYWORDS = ['博士', '碩士', '在職專班', '國際學生專班', '菁英班', '學位學程', '能源電池科技專班', '雙聯學士專班', '外國學生專班']

const SECTION_CLASS = 'gap-0'
const TITLE_CLASS = 'px-4 py-2 lg:px-0'
const CARD_CLASS = 'mx-0 rounded-none md:rounded-none md:border-x-0 lg:rounded-lg lg:border-x overflow-hidden'

const route = useRoute()
const router = useRouter()

const sidebar_open = ref(false)

const open_subs = ref([])

const open_guide_subs = ref([])

const from_route = Boolean(route.params.year)

const selected_year = useLocalRef('mcv2-rule-year', '', from_route ? route.params.year : undefined)
const selected_dept = useLocalRef('mcv2-rule-dept', DEFAULT_ID, from_route ? route.params.dept_id || DEFAULT_ID : undefined)
const selected_rule_id = useLocalRef('mcv2-rule-id', '', from_route ? route.params.rule_id || '' : undefined)
const selected_enroll_term_id = useLocalRef('mcv2-rule-enroll-term')
const selected_sort_mode = useLocalRef('mcv2-rule-sort', 'grade')

const count_dialog_open = ref(false)
const count_dialog_course = ref(null)

const { rule_map, dept_map, loading, loaded, load_error, loadRuleList } = useRuleList()
const { enroll_term_list, enroll_default_term_id, loadEnrollTime } = useEnrollTime()

onMounted(() => {
	if (!enroll_term_list.value.length) loadEnrollTime()
	window.addEventListener('beforeprint', openAllSubs)
})

onUnmounted(() => {
	window.removeEventListener('beforeprint', openAllSubs)
})
const { detail, loading: detail_loading, load_error: detail_load_error, loadRuleDetail } = useRuleDetail()

const not_found = computed(() => {
	const { year, dept_id, rule_id } = route.params
	if (!loaded.value || load_error.value || route.name !== 'rule' || !year) return false
	if (![year, dept_id, rule_id].every(value => !value || /^\d+$/.test(value))) return false
	return !hasRuleSelection(rule_map.value, dept_map.value, year, dept_id || DEFAULT_ID, rule_id)
})

const selected_rule = computed(() => findRule(rule_map.value, dept_map.value, selected_year.value, selected_dept.value, selected_rule_id.value))

const cross_program = computed(() => selected_rule.value?.type === '跨領域')

const enroll_course_term_id = computed(() => detail.value ? selected_enroll_term_id.value : '')

const { course_map } = useEnrollCourses(enroll_course_term_id)

const { isFavorite } = useFavorite()

const { isRuleFavorite, toggleRuleFavorite } = useRuleFavorite()

resyncRuleFavorite()

const { selected_term_id } = useSelectedTerm()

const enroll_favorite_courses = computed(() => {
	const list = []
	for (const courses of course_map.value.values()) {
		for (const course of courses) {
			if (isFavorite(favoriteCourseId(course))) list.push(course)
		}
	}
	return list
})

const count_dialog_conflict_ids = computed(() => {
	const ids = new Set()
	if (!count_dialog_open.value) return ids
	for (const course of count_dialog_course.value?.course_info || []) {
		if (conflictingCourses(course, enroll_favorite_courses.value).length) ids.add(course.id)
	}
	return ids
})

const selected_dept_item = computed(() => findDept(dept_map.value, selected_year.value, selected_dept.value))

const selected_dept_name = computed(() => selected_dept_item.value?.name || '')

const has_dept = computed(() => Boolean(selected_dept_name.value))

const show_program_hint = computed(() => !NO_PROGRAM_DEPT_KEYWORDS.some(keyword => selected_dept_name.value.includes(keyword)))

const filter_summary = computed(() => {
	const info = []
	if (selected_year.value) info.push(`${selected_year.value} 學年入學`)
	if (selected_rule.value) info.push(ruleDisplayName(selected_rule.value))
	else if (selected_dept_name.value) info.push(selected_dept_name.value)
	return info
})

const page_heading = computed(() => filter_summary.value.join(' ') || '畢業學分門檻查詢')

const rule_favorited = computed(() => isRuleFavorite(selected_year.value, selected_dept.value, selected_rule_id.value))

const rule_favorite_count = computed(() => countRuleFavorites(rule_map.value, dept_map.value))

function toggleRule() {
	if (!rule_favorited.value && rule_favorite_count.value >= RULE_FAVORITE_MAX) {
		return toast.error(`最多只能收藏 ${RULE_FAVORITE_MAX} 張總表`, { description: '請先取消其他收藏的總表' })
	}
	const result = toggleRuleFavorite(selected_year.value, selected_dept.value, selected_rule_id.value)
	if (!result) return
	toast.success(result === 'added' ? '總表已收藏' : '總表已取消收藏', {
		description: filter_summary.value.join(' ')
	})
}

function toCategories(list, sort_mode) {
	return (list || []).map(category => ({
		...category,
		...splitRuleName(category.name),
		category_list: (category.category_list || []).map(sub => ({
			...sub,
			...splitRuleName(sub.name),
			course_list: sortRuleCourses(sub.course_list, sort_mode)
		}))
	}))
}

function openAll(list) {
	return list.map(category => (category.category_list || []).map((_, index) => String(index)))
}

const categories = computed(() => toCategories(detail.value?.rule, selected_sort_mode.value))

const guide_categories = computed(() => toCategories(detail.value?.guide, selected_sort_mode.value)
	.map(category => ({ ...category, display_name: `修課指引 - ${category.display_name}` })))

const contact = computed(() => {
	const [dept_name, staff_name, ext, email] = (detail.value?.contact || []).map(value => (value || '').trim())
	if (!dept_name && !staff_name && !ext && !email) return null
	const tel = schoolTel(ext)
	return {
		name: [dept_name, staff_name].filter(Boolean).join(' '),
		phone_href: tel.href,
		phone_text: tel.text,
		email
	}
})

const documents = computed(() => (detail.value?.document || [])
	.map(item => ({ title: (item.title || '').trim(), url: (item.url || '').trim() }))
	.filter(item => item.url))

async function copyText(text, label) {
	try {
		await navigator.clipboard.writeText(text)
		toast.success(spaceText(`已複製${label}`))
	} catch {
		toast.error(spaceText(`${label}複製失敗`))
	}
}

const remarks = computed(() => (detail.value?.remark || [])
	.map(text => (text || '').trim())
	.filter(text => text && text.length >= 10))

const open_sub_opened = computed(() => {
	const category_list = [...categories.value, ...guide_categories.value]
	const opened_list = [...open_subs.value, ...open_guide_subs.value]
	return category_list.every((category, index) => !(category.category_list || []).length || opened_list[index]?.length)
})

const show_detail = computed(() => Boolean(detail.value) && !detail_load_error.value)

const show_empty_hint = computed(() => !loading.value && !load_error.value && !detail_loading.value && !detail_load_error.value && !detail.value)

function openAllSubs() {
	open_subs.value = openAll(categories.value)
	open_guide_subs.value = openAll(guide_categories.value)
}

function toggleAllSubs() {
	if (!open_sub_opened.value) {
		openAllSubs()
		return
	}
	open_subs.value = categories.value.map(() => [])
	open_guide_subs.value = guide_categories.value.map(() => [])
}

function syncEnrollTerm() {
	if (selected_enroll_term_id.value) selected_term_id.value = selected_enroll_term_id.value
}

function openCount({ course, courses }) {
	count_dialog_course.value = { ...course, course_info: courses }
	count_dialog_open.value = true
}

function reloadRuleDetail() {
	loadRuleDetail(selected_year.value, selected_dept.value, selected_rule_id.value, { force: true })
}

watch([selected_year, selected_dept, selected_rule_id], ([year, dept, rule_id]) => {
	const path = ruleRoutePath(year, dept, rule_id)
	if (path !== route.path) router.replace(path)
	loadRuleDetail(year, dept, rule_id)
}, { immediate: true })

watch([selected_year, selected_rule, not_found], ([year, rule, missing]) => {
	setPageMeta(missing ? NOT_FOUND_META : rulePageMeta(year, ruleDisplayName(rule)))
	sendPageView(route.fullPath)
}, { immediate: true })

watch(detail, value => {
	open_subs.value = (value?.rule || []).map(() => [])
	open_guide_subs.value = (value?.guide || []).map(() => [])
})

watch(() => route.path, () => {
	if (route.name !== 'rule' || !route.params.year) return
	selected_year.value = route.params.year
	selected_dept.value = route.params.dept_id || DEFAULT_ID
	selected_rule_id.value = route.params.rule_id || ''
})
</script>

<template>
	<LoadingOverlay v-if="loading" text="課程總表讀取中…" />

	<div class="flex w-full flex-1 flex-col">
		<h1 class="sr-only">{{ page_heading }}</h1>

		<LoadError v-if="load_error" :error="load_error" title="課程總表讀取失敗" @retry="loadRuleList({ force: true })" />

		<div v-else class="mx-auto flex w-full max-w-7xl flex-1 lg:px-4">
			<FilterSidebar v-model:open="sidebar_open">
				<RuleFilter
					v-model:year="selected_year"
					v-model:dept="selected_dept"
					v-model:rule-id="selected_rule_id"
					v-model:enroll-term-id="selected_enroll_term_id"
					v-model:sort-mode="selected_sort_mode"
					:rule-map="rule_map"
					:dept-map="dept_map"
					:enroll-term-list="enroll_term_list"
					:default-enroll-term-id="enroll_default_term_id"
					:disabled="loading"
					:not-found="not_found"
					@favorite-select="sidebar_open = false"
				/>
			</FilterSidebar>

			<div class="flex w-full min-w-0 flex-1 flex-col lg:pl-6">
				<div
					class="sticky top-[var(--nav-h)] z-30 flex items-center gap-2 bg-color-2/95 px-4 py-0.5 lg:px-0 lg:pt-2"
					:class="show_detail ? '' : 'lg:hidden'"
				>
					<button
						v-if="show_detail"
						type="button"
						class="-ml-2 shrink-0 p-2 print:hidden"
						:aria-label="`${rule_favorited ? '取消收藏' : '收藏'} ${page_heading}`"
						@click="toggleRule()"
					>
						<Star class="size-4" :class="rule_favorited ? 'fill-amber-400 text-amber-400' : 'text-color-5 hover:text-color-7'" />
					</button>

					<button
						type="button"
						class="flex min-w-0 flex-1 items-center justify-start gap-2 py-2 text-sm font-medium lg:hidden"
						@click="sidebar_open = true"
					>
						<span class="min-w-0 text-left">
							<FilterSummary :parts="filter_summary" fallback="篩選" />
						</span>
						<ChevronDown class="size-4 shrink-0 text-color-6 print:hidden" />
					</button>

					<div class="hidden gap-1 text-sm font-medium lg:flex" v-if="selected_rule">
						<FilterSummary :parts="filter_summary" separator-class="text-color-6" />
					</div>

					<button
						v-if="show_detail"
						type="button"
						class="ml-auto flex shrink-0 items-center gap-1 py-2 pl-3 text-sm text-color-6 hover:text-color-8 print:hidden"
						@click="toggleAllSubs"
					>
						<component :is="open_sub_opened ? ChevronsDownUp : ChevronsUpDown" class="size-4" />
						{{ open_sub_opened ? '全部收合' : '全部展開' }}
					</button>
				</div>

				<div class="flex min-h-0 flex-1 flex-col px-0">
					<StateBlock
						v-if="not_found"
						:icon="SearchX"
						title="找不到這個課程總表"
						description="總表可能已下架，請重新選擇入學學年度 / 系所 / 總表"
						container-class="flex-1 px-6 py-24"
					/>

					<InlineLoading v-else-if="detail_loading" text="課程總表讀取中…" container-class="m-auto py-16" />

					<LoadError
						v-else-if="detail_load_error"
						:error="detail_load_error"
						title="課程總表讀取失敗"
						description="請切換其他入學學年度 / 系所 / 總表，或稍後再試一次"
						@retry="reloadRuleDetail"
					/>

					<div v-else-if="show_detail" class="mb-4 flex flex-col gap-4">
						<SectionCard title="說明" :section-class="SECTION_CLASS" :title-class="TITLE_CLASS" :card-class="`${CARD_CLASS} p-4`">
							<HintList>
								<template v-if="has_dept">
									<li v-if="show_program_hint">須修畢<b class="font-medium">入學課程總表</b>，並須<b class="font-medium">任選一個學分學程</b>（跨領域或第二專長）才能畢業。</li>
									<li v-else>須修畢<b class="font-medium">入學課程總表</b>才能畢業。</li>
								</template>
								<li>點擊各分類即可展開該分類課程。</li>
								<li>切換<b class="font-medium">欲選課學期</b>即可查看各課程在該學期有沒有開課。</li>
								<li><b class="font-medium">此頁面僅提供畢業學分門檻，其他畢業門檻（如路跑、游泳、英文、專業證照等）請見學校及系所規定。</b></li>
								<li v-if="cross_program">
									標有 <Badge size="xs" :class="CROSS_DEPT_BADGE_CLASS">外系</Badge> 的是<b class="font-medium">非入學系所</b>的課程，僅供參考，實際以開課資料為準。
								</li>
							</HintList>
						</SectionCard>

						<RuleCategoryList
							v-model:open="open_subs"
							:categories="categories"
							:course-map="course_map"
							:cross-program="cross_program"
							:dept-id="selected_dept"
							:course-dept="selected_dept_item?.course_dept"
							:term-id="enroll_course_term_id"
							@count-click="openCount"
						/>

						<SponsorAd :section-class="SECTION_CLASS" :title-class="TITLE_CLASS" :card-class="`${CARD_CLASS} lg:border-x-3`" />

						<RuleCategoryList
							v-model:open="open_guide_subs"
							:categories="guide_categories"
							:course-map="course_map"
							:cross-program="cross_program"
							:dept-id="selected_dept"
							:course-dept="selected_dept_item?.course_dept"
							:term-id="enroll_course_term_id"
							@count-click="openCount"
						/>

						<SectionCard v-if="remarks.length" title="備註" :section-class="SECTION_CLASS" :title-class="TITLE_CLASS" :card-class="`${CARD_CLASS} flex flex-col gap-3 p-4 text-sm`">
							<RemarkText v-for="(text, index) in remarks" :key="index" :text="text" />
						</SectionCard>

						<SectionCard v-if="contact" title="承辦人" :section-class="SECTION_CLASS" :title-class="TITLE_CLASS" :card-class="`${CARD_CLASS} flex flex-col gap-3 p-4 text-sm`">
							<p v-if="contact.name" class="break-words">{{ contact.name }}</p>
							<div class="flex flex-wrap gap-2">
								<div class="flex max-w-full">
									<Button as="a" variant="outline" size="sm" class="min-w-0 rounded-r-none" :href="contact.phone_href">
										<Phone />
										<span class="truncate">{{ contact.phone_text }}</span>
									</Button>
									<Button variant="outline" size="sm" class="-ml-px rounded-l-none px-2" aria-label="複製電話" @click="copyText(contact.phone_text, '電話')">
										<Copy />
									</Button>
								</div>
								<div v-if="contact.email" class="flex max-w-full">
									<Button as="a" variant="outline" size="sm" class="min-w-0 rounded-r-none" :href="`mailto:${contact.email}`">
										<Mail />
										<span class="truncate">{{ contact.email }}</span>
									</Button>
									<Button variant="outline" size="sm" class="-ml-px rounded-l-none px-2" aria-label="複製 E-mail" @click="copyText(contact.email, 'E-mail')">
										<Copy />
									</Button>
								</div>
							</div>
						</SectionCard>

						<SectionCard v-if="documents.length" title="檔案下載" :section-class="SECTION_CLASS" :title-class="TITLE_CLASS" :card-class="`${CARD_CLASS} flex flex-wrap gap-2 p-4 text-sm`">
							<Button
								v-for="(item, index) in documents"
								:key="index"
								as="a"
								variant="outline"
								size="sm"
								class="min-w-0"
								:href="item.url"
								target="_blank"
								rel="nofollow noopener noreferrer"
							>
								<FileDown />
								<span class="truncate">{{ item.title || '下載檔案' }}</span>
							</Button>
						</SectionCard>
					</div>

					<p v-else-if="show_empty_hint" class="m-auto text-center text-sm text-color-6">請選擇入學系所或課程總表</p>
				</div>
			</div>
		</div>

		<CourseListDialog v-if="count_dialog_course" v-model:open="count_dialog_open" :title="count_dialog_course.name" :count="count_dialog_course.course_info.length">
			<template #description>
				<span>{{ formatTermLabel(selected_enroll_term_id) }}</span>
			</template>
			<CourseRow
				v-for="course in count_dialog_course.course_info"
				:key="course.id"
				:course="course"
				:fields="['badges', 'dept', 'teacher', 'credit', 'time', 'remark']"
				target_blank
				favorite
				:conflict="count_dialog_conflict_ids.has(course.id)"
				@add="syncEnrollTerm()"
				@click="count_dialog_open = false"
			/>
		</CourseListDialog>
	</div>
</template>
