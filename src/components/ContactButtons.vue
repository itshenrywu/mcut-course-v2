<script setup>
import { computed } from 'vue'
import { Copy, Mail, Phone } from '@lucide/vue'
import { schoolTel, spaceText } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { toast } from '@/components/ui/sonner'

const props = defineProps({
	ext: {
		type: String,
		default: ''
	},
	email: {
		type: String,
		default: ''
	}
})

const tel = computed(() => schoolTel(props.ext))

async function copyText(text, label) {
	try {
		await navigator.clipboard.writeText(text)
		toast.success(spaceText(`已複製${label}`))
	} catch {
		toast.error(spaceText(`${label}複製失敗`))
	}
}
</script>

<template>
	<div v-if="ext || email" class="flex flex-wrap gap-2">
		<div v-if="ext" class="flex max-w-full">
			<Button as="a" variant="outline" size="sm" class="min-w-0 shrink rounded-r-none" :href="tel.href">
				<Phone />
				<span class="truncate">{{ tel.text }}</span>
			</Button>
			<Button variant="outline" size="sm" class="-ml-px rounded-l-none px-2" aria-label="複製電話" @click="copyText(tel.text, '電話')">
				<Copy />
			</Button>
		</div>
		<div v-if="email" class="flex max-w-full">
			<Button as="a" variant="outline" size="sm" class="min-w-0 shrink rounded-r-none" :href="`mailto:${email}`">
				<Mail />
				<span class="truncate">{{ email }}</span>
			</Button>
			<Button variant="outline" size="sm" class="-ml-px rounded-l-none px-2" aria-label="複製 E-mail" @click="copyText(email, 'E-mail')">
				<Copy />
			</Button>
		</div>
	</div>
</template>
