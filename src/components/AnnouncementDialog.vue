<script setup>
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog'
import { useAnnouncement } from '@/lib/announcement'
import { spaceText } from '@/lib/utils'

const { current_dialog, dismissAnnouncement } = useAnnouncement()

function onEscape(event) {
	if (current_dialog.value?.can_dismiss) dismissAnnouncement(current_dialog.value)
	else event.preventDefault()
}
</script>

<template>
	<Dialog :open="Boolean(current_dialog)">
		<DialogContent
			v-if="current_dialog"
			class="max-w-sm"
			overlay-class="bg-black/80"
			:show-close-button="false"
			@escape-key-down="onEscape"
			@pointer-down-outside.prevent
			@focus-outside.prevent
			@interact-outside.prevent
		>
			<DialogHeader>
				<DialogTitle>{{ current_dialog.label || '公告' }}</DialogTitle>
				<DialogDescription class="whitespace-pre-line">{{ spaceText(current_dialog.content) }}</DialogDescription>
			</DialogHeader>
			<DialogFooter v-if="current_dialog.can_dismiss">
				<Button @click="dismissAnnouncement(current_dialog)">我知道了</Button>
			</DialogFooter>
		</DialogContent>
	</Dialog>
</template>
