<script setup>
import { ref, computed, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { UsersRound, BookCheck, Clock, CalendarClock, Info, ChevronRight } from '@lucide/vue'
import TeacherIcon from '@/components/icons/TeacherIcon.vue'
import { getCourseDetail, getSimilarCourses, getCachedSimilarCourses } from '@/api/course'
import { formatCourseTime, formatCourseTimes, formatSectionRange, courseIdFromRoute, getCourseBasic, getCourseMap, formatLimit, formatDeptClass, courseGradeClass, teacherName, hasRemark, isNoFixedTime, isBlockCourse, isAltCourse, conflictingCourses } from '@/lib/course'
import { parseOfficeTime, parseSchedule } from '@/lib/schedule-format'
import { termIdFromCourseId, formatTermLabel, getStoredTermList } from '@/lib/term'
import { useLatestRequest } from '@/lib/loader'
import { loadErrorInfo } from '@/lib/report'
import { setPageMeta } from '@/lib/meta'
import { sendPageView } from '@/lib/analytics'
import { coursePageMeta } from '@/config/page-meta'
import { useFavorite } from '@/lib/favorite'
import { Badge } from '@/components/ui/badge'
import CourseRow from '@/components/CourseRow.vue'
import CourseBadges from '@/components/CourseBadges.vue'
import { Dialog, DialogTrigger, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import LoadingOverlay from '@/components/LoadingOverlay.vue'
import LoadError from '@/components/LoadError.vue'
import FavoriteStar from '@/components/FavoriteStar.vue'
import NotFoundState from '@/components/NotFoundState.vue'
import CourseListDialog from '@/components/CourseListDialog.vue'
import DefinitionList from '@/components/DefinitionList.vue'
import DefinitionRow from '@/components/DefinitionRow.vue'
import InlineLoading from '@/components/InlineLoading.vue'
import SponsorAd from '@/components/SponsorAd.vue'
import SectionCard from '@/components/SectionCard.vue'
import ContactButtons from '@/components/ContactButtons.vue'

const route = useRoute()
const { favorite_ids } = useFavorite()

const loading = ref(false)
const detail_loading = ref(false)
const load_error = ref(null)
const course = ref(null)
const detail = ref([])
const teacher_info = ref([])
const schedule = ref([])
const similar_courses = ref([])
const similar_open = ref(false)
const favorite_courses = ref([])

const startFavoriteRequest = useLatestRequest()
const startLoadRequest = useLatestRequest()
const favorite_course_map = new Map()

let last_load_failure = null

const newest_year = computed(() => getStoredTermList().map(t => t.slice(0, 3)).sort().at(-1) || '')

const other_similar = computed(() =>
	similar_courses.value
		.filter(c => c.id !== course.value?.id)
		.sort((a, b) => b.id.localeCompare(a.id))
)

const grouped_similar = computed(() => {
	const groups = []
	const group_map = {}
	for (const c of other_similar.value) {
		const term_id = termIdFromCourseId(c.id)
		if (!group_map[term_id]) {
			group_map[term_id] = { term_id, label: formatTermLabel(term_id), courses: [] }
			groups.push(group_map[term_id])
		}
		group_map[term_id].courses.push(c)
	}
	return groups
})

const has_newest_year = computed(() =>
	year.value != newest_year.value && similar_courses.value.some(c => c.id.slice(0, 3) == newest_year.value)
)

const has_other_year = computed(() =>
	similar_courses.value.some(c => c.id.slice(0, 3) != year.value)
)

const has_extra = computed(() =>
	detail.value.length > 0 || schedule.value.length > 0 || teacher_info.value.some(teacher => teacher.office_time)
)

const has_limit = computed(() => course.value?.max != null && course.value?.min != null)

const has_course_info = computed(() =>
	course.value?.hour != null || has_limit.value || detail.value.length > 0
)

const deptClass = computed(() => course.value ? formatDeptClass(course.value) : '')

const teacher_name = computed(() => teacherName(course.value))

const dept_class_query = computed(() => {
	if (!course.value?.dept) return null
	return {
		term_id: termIdFromCourseId(course.value.id),
		dept: course.value.dept,
		grade_class: courseGradeClass(course.value) || 'any',
		enroll_type: 'any'
	}
})

const teacher_query = computed(() => {
	if (!teacher_name.value) return null
	return {
		term_id: termIdFromCourseId(course.value.id),
		kw: teacher_name.value,
		dept: 'any',
		grade_class: 'any',
		enroll_type: 'any'
	}
})

const no_fixed_time = computed(() => isNoFixedTime(course.value))

const block_course = computed(() => isBlockCourse(course.value))

const conflict_courses = computed(() => conflictingCourses(course.value, favorite_courses.value))

const is_alt = computed(() => !!course.value && isAltCourse(course.value))

const year = computed(() => course.value?.id.slice(0, 3) || '')
const term_label = computed(() => course.value ? formatTermLabel(termIdFromCourseId(course.value.id)) : '')

async function loadBasic(id, isLatest) {
	try {
		const basic = await getCourseBasic(id)
		if (!isLatest()) return null
		if (basic) {
			course.value = course.value ? { ...basic, ...course.value } : basic
			loading.value = false
		}
		return basic
	} catch (error) {
		console.error(error)
		last_load_failure = error
		return null
	}
}

async function loadDetail(id, isLatest) {
	detail_loading.value = true
	try {
		const data = await getCourseDetail(id)
		if (!isLatest()) return false
		if (data.course) course.value = { ...course.value, ...data.course }
		detail.value = data.detail || []
		teacher_info.value = (data.teacher_info || []).map(teacher => ({ ...teacher, office_time: parseOfficeTime(teacher.office_time) }))
		schedule.value = data.schedule || []
		if (course.value) loading.value = false
		return true
	} catch (error) {
		console.error(error)
		last_load_failure = error
		return false
	} finally {
		if (isLatest()) detail_loading.value = false
	}
}

async function loadSimilar(id, isLatest) {
	let fetched = false
	const fetch_promise = getSimilarCourses(id).then(courses => {
		fetched = true
		if (isLatest()) similar_courses.value = courses
	}, error => {
		console.error(error)
	})
	const cached = await getCachedSimilarCourses(id)
	if (cached && !fetched && isLatest()) similar_courses.value = cached
	await fetch_promise
}

async function loadFavoriteCourses(id) {
	const term_id = termIdFromCourseId(id)
	const ids = [...favorite_ids.value].filter(favorite_id => favorite_id !== id && termIdFromCourseId(favorite_id) === term_id)
	const isLatest = startFavoriteRequest()
	if (!ids.length) {
		favorite_courses.value = []
		return
	}
	const unknown_ids = ids.filter(favorite_id => !favorite_course_map.has(favorite_id))
	if (unknown_ids.length) {
		try {
			const map = await getCourseMap(unknown_ids)
			for (const [course_id, favorite] of map) favorite_course_map.set(course_id, favorite)
		} catch (error) {
			console.error(error)
		}
	}
	if (!isLatest()) return
	favorite_courses.value = ids.map(favorite_id => favorite_course_map.get(favorite_id)).filter(favorite => favorite?.time?.length)
}

async function load(id = courseIdFromRoute(route.params.short_term_id, route.params.course_no)) {
	if (!id) return
	const isLatest = startLoadRequest()
	course.value = null
	last_load_failure = null
	load_error.value = null
	detail.value = []
	teacher_info.value = []
	schedule.value = []
	similar_courses.value = []
	similar_open.value = false
	loading.value = true
	loadSimilar(id, isLatest)
	// 詳細資料也帶有課程基本欄位, 哪個先回來就先畫, 首次進站不必等整學期課表下載完
	const [basic, detail_ok] = await Promise.all([loadBasic(id, isLatest), loadDetail(id, isLatest)])
	if (!isLatest()) return
	loading.value = false
	if (!basic && !detail_ok) {
		course.value = null
		load_error.value = loadErrorInfo(last_load_failure)
	}
}

watch(course, c => {
	if (!c) return
	setPageMeta(coursePageMeta(c))
	sendPageView(route.fullPath)
})

const schedule_rows = computed(() => parseSchedule(schedule.value))

const show_schedule_teacher = computed(() =>
	schedule_rows.value.some(row => row.teachers.some(teacher => teacher !== course.value?.teacher))
)

const detail_rows = computed(() => detail.value.map(([label, content]) => ({
	label,
	content,
	tags: label === '教學方法' ? (content || '').split(',').map(t => t.trim()).filter(Boolean) : null
})))

watch(() => courseIdFromRoute(route.params.short_term_id, route.params.course_no), id => { if (id) load(id) }, { immediate: true })

watch([() => course.value?.id, favorite_ids], ([id]) => {
	if (id) loadFavoriteCourses(id)
	else favorite_courses.value = []
}, { immediate: true })
</script>

<template>
	<LoadingOverlay v-if="loading || (!course && detail_loading)" text="課程讀取中…" />
	<LoadError v-else-if="load_error" :error="load_error" :level="1" @retry="load()" />

	<NotFoundState v-else-if="!course" title="找不到這門課程" description="此門課程可能已下架" link-to="/course" link-text="重新查詢" />

	<div v-else class="mx-auto flex w-full max-w-4xl flex-col gap-8 px-4 py-6 lg:px-0">
		<section class="flex flex-col gap-4">
			<div class="flex items-start justify-between">
				<div class="flex flex-col gap-1.5">
					<div class="text-sm text-color-6">
						{{ term_label }}<template v-if="!is_alt">・<span class="font-mono">{{ course.id }}</span></template>
					</div>
					<h1 class="text-2xl font-bold tracking-tight">{{ course.name }}</h1>
					<div class="flex flex-wrap items-center gap-2">
						<CourseBadges :course="course" />
					</div>
				</div>
				<FavoriteStar
					class="flex size-10 shrink-0 items-center justify-center rounded-lg hover:bg-color-2"
					:course="course"
					:conflict="conflict_courses.length > 0"
					size="lg"
					sync-term
				/>
			</div>

			<div class="flex flex-wrap gap-x-6 gap-y-3 text-sm md:grid md:grid-cols-3">
				<div class="flex items-center gap-2">
					<UsersRound class="size-4 shrink-0 text-color-5" />
					<RouterLink
						v-if="dept_class_query"
						class="flex items-center gap-1 hover:text-color-6 md:gap-2"
						:to="{ name: 'course', query: dept_class_query }"
						aria-label="搜尋這個班級的課程"
					>
						<span>{{ deptClass }}</span>
						<ChevronRight class="size-4 shrink-0 text-color-5" />
					</RouterLink>
					<span v-else>{{ deptClass }}</span>
				</div>
				<div class="flex items-center gap-2">
					<TeacherIcon class="size-4 shrink-0 text-color-5" />
					<RouterLink
						v-if="teacher_query"
						class="flex items-center gap-1 hover:text-color-6 md:gap-2"
						:to="{ name: 'course', query: teacher_query }"
						aria-label="搜尋這位老師的課程"
					>
						<span>{{ course.teacher }}</span>
						<ChevronRight class="size-4 shrink-0 text-color-5" />
					</RouterLink>
					<span v-else>{{ course.teacher }}</span>
				</div>
				<div class="flex items-center gap-2">
					<BookCheck class="size-4 shrink-0 text-color-5" />
					<span class="font-num tabular-nums">{{ course.credit }} 學分</span>
				</div>
				<div class="flex items-start gap-2 md:col-span-full">
					<Clock class="size-4 h-[1lh] shrink-0 text-color-5" />
					<div class="flex flex-wrap items-center gap-x-3 gap-y-1">
						<Dialog v-if="course.time?.length">
							<DialogTrigger class="text-left underline decoration-dotted underline-offset-2 hover:text-color-6" aria-label="查看上課時間">
								{{ formatCourseTimes(course) }}
							</DialogTrigger>
							<DialogContent class="max-w-xs">
								<DialogHeader>
									<DialogTitle>上課時間</DialogTitle>
								</DialogHeader>
								<p v-if="block_course" class="text-sm text-color-6">
									塊狀課程實際上課日期請參考備註及教學進度表，或詢問授課老師及開課單位。
								</p>
								<p v-else-if="no_fixed_time" class="text-sm text-color-6">
									系統上無表定上課時間，請參考備註及教學進度表，或詢問授課老師及開課單位。
								</p>
								<div v-else class="flex flex-col">
									<div class="flex max-h-[60dvh] flex-col overflow-y-auto">
										<div v-for="(time, index) in course.time" :key="index" class="flex items-center justify-between gap-3 py-1 text-sm">
											<span>{{ formatCourseTime(time, course) }}</span>
											<span class="font-num text-xs text-color-6 tabular-nums">{{ formatSectionRange(time.section) }}</span>
										</div>
									</div>
									<p class="mt-2 text-xs text-color-6">
										實際上課日期請參考備註及教學進度表，或詢問授課老師及開課單位。
									</p>
								</div>
							</DialogContent>
						</Dialog>
						<span v-else class="text-color-6">未定</span>
					</div>
				</div>
				<div v-if="hasRemark(course)" class="flex w-full items-start gap-2 md:col-span-full">
					<Info class="size-4 h-[1lh] shrink-0 text-color-5" />
					<span class="whitespace-pre-line">{{ course.remark }}</span>
				</div>
			</div>

			<CourseListDialog v-if="other_similar.length" v-model:open="similar_open" title="歷年開課 / 各系所開課" :count="other_similar.length" list-class="gap-0">
				<template #trigger>
					<DialogTrigger
						class="flex w-full items-center gap-3 rounded-lg border bg-color-1 p-4 text-left text-sm hover:bg-color-3"
					>
						<CalendarClock class="size-5 shrink-0 text-color-6" />
						<span class="flex-1">
							<template v-if="has_newest_year">這是較舊學期的課程，查看 {{ newest_year }} 學年開課資料</template>
							<template v-else-if="has_other_year">這門課在其他學年也有開設，查看歷年開課紀錄</template>
							<template v-else>其他系所也有開設這門課，查看各系所的開課紀錄</template>
						</span>
						<ChevronRight class="size-4 shrink-0 text-color-5" />
					</DialogTrigger>
				</template>
				<div v-for="group in grouped_similar" :key="group.term_id" class="flex flex-col gap-1 pb-3 last:pb-0">
					<div class="sticky -top-[2px] z-10 bg-color-1 px-2 pt-2 pb-1 text-xs font-medium text-color-6">
						{{ group.label }}
					</div>
					<CourseRow
						v-for="_course in group.courses"
						:key="_course.id"
						:course="_course"
						:fields="['badges', 'dept', 'teacher', 'credit']"
						@click="similar_open = false"
					/>
				</div>
			</CourseListDialog>
		</section>

		<SectionCard v-if="has_course_info" title="課程資訊" :card="false">
			<DefinitionList>
				<DefinitionRow v-if="course.hour != null" label="時數">
					{{ course.hour }} 小時<span class="text-xs text-color-6">（實際上課時間以課表為準）</span>
				</DefinitionRow>
				<DefinitionRow v-if="has_limit" label="人數限制">{{ formatLimit(course.min, course.max) }}</DefinitionRow>
				<DefinitionRow
					v-for="({ label, content, tags }, index) in detail_rows"
					:key="index"
					:label="label"
					:dd-class="tags ? 'flex flex-wrap items-center gap-1.5' : 'whitespace-pre-line'"
				>
					<template v-if="tags">
						<Badge v-for="tag in tags" :key="tag" variant="secondary">{{ tag }}</Badge>
						<span v-if="!tags.length" class="text-sm text-color-4">—</span>
					</template>
					<template v-else>
						<span v-if="(content || '').trim()">{{ content }}</span>
						<span v-else class="text-color-4">—</span>
					</template>
				</DefinitionRow>
			</DefinitionList>
		</SectionCard>

		<InlineLoading v-if="detail_loading" text="課程詳細資料讀取中…" container-class="-mx-4 rounded-none border-y border-dashed py-10 text-center sm:mx-0 sm:rounded-lg sm:border" />

		<p v-else-if="!has_extra" class="-mx-4 rounded-none border-y border-dashed py-10 text-center text-sm text-color-6 sm:mx-0 sm:rounded-lg sm:border">
			授課老師尚未填寫課程大綱與教學進度表
			<template v-if="other_similar.length && has_other_year">
				<br>
				<button
					type="button"
					class="text-color-10 underline decoration-dotted underline-offset-2 hover:text-color-9"
					@click="similar_open = true"
				>查看歷年開課紀錄</button>
			</template>
		</p>

		<SectionCard v-if="teacher_info.length" title="授課老師" :card="false">
			<div class="-mx-4 flex flex-col divide-y rounded-none border-y bg-color-1 sm:mx-0 sm:rounded-lg sm:border">
				<div v-for="teacher in teacher_info" :key="teacher.name" class="flex flex-col gap-2 p-4 text-sm">
					<div class="flex items-baseline gap-2">
						<span class="shrink-0 font-medium">{{ teacher.name }}</span>
						<span v-if="teacher.dept" class="text-xs text-color-6">{{ teacher.dept }}</span>
					</div>
					<div class="flex flex-col gap-0.5">
						<span class="text-xs text-color-6">Office Hours</span>
						<span v-if="teacher.office_time" class="whitespace-pre-line wrap-anywhere">{{ teacher.office_time }}</span>
						<span v-else class="text-color-6">未填寫</span>
					</div>
					<div class="flex flex-col gap-0.5">
						<span class="text-xs text-color-6">聯絡方式</span>
						<ContactButtons v-if="teacher.ext || teacher.email" class="mt-1" :ext="teacher.ext" :email="teacher.email" />
						<span v-else class="text-color-6">未提供</span>
					</div>
				</div>
			</div>
		</SectionCard>

		<SponsorAd card-class="-mx-4 rounded-none sm:mx-0 sm:rounded-lg sm:border-x-3" />

		<SectionCard v-if="schedule.length" title="教學進度表" :card="false">
			<div class="-mx-4 rounded-none border-y bg-color-1 sm:mx-0 sm:rounded-lg sm:border">
				<table class="w-full text-sm">
					<tbody class="divide-y">
						<tr v-for="(row, index) in schedule_rows" :key="index" class="align-top">
							<td class="w-25 px-4 py-3 text-color-6 sm:w-40">
								<div class="flex flex-col font-num font-medium whitespace-nowrap tabular-nums sm:flex-row sm:gap-1">
									<span>{{ row.date_text }}</span>
									<span v-if="row.sections.length">{{ row.sections.join('、') }}</span>
								</div>
								<div v-if="show_schedule_teacher && row.teachers.length" class="mt-1 flex items-start gap-1 text-xs">
									<TeacherIcon class="size-3.5 h-[1lh] shrink-0 text-color-5" />
									<span class="break-keep">{{ row.teachers.join('、') }}</span>
								</div>
							</td>
							<td class="py-3 pr-4 wrap-anywhere">
								<div class="flex flex-col gap-1">
									<div v-if="row.progress" class="font-medium whitespace-pre-line">{{ row.progress }}</div>
									<div v-if="row.content" class="whitespace-pre-line text-color-6">{{ row.content }}</div>
									<div v-if="row.homework" class="flex items-baseline gap-1.5 text-xs text-color-6">
										<Badge variant="secondary">作業</Badge>
										<span class="min-w-0 flex-1 whitespace-pre-line">{{ row.homework }}</span>
									</div>
									<div v-if="row.remark" class="flex items-baseline gap-1.5 text-xs text-color-6">
										<Badge variant="secondary">備註</Badge>
										<span class="min-w-0 flex-1 whitespace-pre-line">{{ row.remark }}</span>
									</div>
									<span v-if="!row.progress && !row.content && !row.homework && !row.remark" class="text-color-4">—</span>
								</div>
							</td>
						</tr>
					</tbody>
				</table>
			</div>
		</SectionCard>
	</div>
</template>
