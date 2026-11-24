<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, shallowRef, useTemplateRef } from 'vue'

type Side = 'first' | 'second'

withDefaults(defineProps<{ as?: 'div' | 'section' }>(), { as: 'div' })

const container = useTemplateRef<HTMLElement>('container')
// The two panels that show side by side. The divider sits between them.
const pair = shallowRef<[HTMLElement, HTMLElement] | null>(null)
// The share of the width that the first panel takes. Null keeps the layout of the view.
const ratio = shallowRef<number | null>(null)
const collapsed = shallowRef<Side | null>(null)
const dragging = shallowRef(false)
const dividerLeft = shallowRef(0)
const valueNow = computed(() =>
    collapsed.value === 'first'
        ? 0
        : collapsed.value === 'second'
          ? 100
          : Math.round((ratio.value ?? measuredRatio()) * 100),
)
let mutations: MutationObserver | null = null
let syncFrame = 0

const shown = (panel: HTMLElement) =>
    panel.dataset.splitHidden !== undefined || getComputedStyle(panel).display !== 'none'

function measuredRatio() {
    const width = container.value?.clientWidth ?? 0
    return pair.value === null || width === 0 ? 0.5 : pair.value[0].offsetWidth / width
}

function clear(panel: HTMLElement) {
    panel.style.flex = ''
    panel.style.minWidth = ''
    panel.style.maxWidth = ''
    panel.style.display = ''
    delete panel.dataset.splitHidden
}

function apply() {
    if (pair.value === null) {
        return
    }

    const [first, second] = pair.value

    for (const [panel, side] of [
        [first, 'first'],
        [second, 'second'],
    ] as const) {
        if (collapsed.value === side) {
            panel.dataset.splitHidden = ''
            panel.style.display = 'none'
        } else if (panel.dataset.splitHidden !== undefined) {
            delete panel.dataset.splitHidden
            panel.style.display = ''
        }
    }

    // The open panel of a closed pair takes the full width.
    if (collapsed.value !== null || ratio.value !== null) {
        first.style.flex =
            collapsed.value !== null || ratio.value === null
                ? '1 1 0'
                : `0 0 calc(${ratio.value * 100}% - ${dividerWidth() / 2}px)`
        second.style.flex = '1 1 0'
        first.style.minWidth = second.style.minWidth = '0'
        first.style.maxWidth = second.style.maxWidth = 'none'
    }

    place()
}

const dividerWidth = () =>
    container.value === null ? 0 : parseFloat(getComputedStyle(container.value).columnGap) || 0

function place() {
    const element = container.value

    if (element === null || pair.value === null) {
        return
    }

    // The divider of a closed panel sits across the edge of the open panel.
    dividerLeft.value =
        collapsed.value === 'first'
            ? -dividerWidth() / 2
            : collapsed.value === 'second'
              ? element.clientWidth - dividerWidth() / 2
              : pair.value[0].offsetLeft + pair.value[0].offsetWidth
}

// Finds the panels that show. A new pair starts from the layout of the view.
function sync() {
    const element = container.value

    if (element === null) {
        return
    }

    const panels = [...element.children].filter(
        (child): child is HTMLElement =>
            child instanceof HTMLElement && child.classList.contains('base-panel') && shown(child),
    )
    const next = panels.length === 2 ? (panels as [HTMLElement, HTMLElement]) : null

    if (next?.[0] !== pair.value?.[0] || next?.[1] !== pair.value?.[1]) {
        pair.value?.forEach(clear)
        pair.value = next
        ratio.value = null
        collapsed.value = null
    }

    apply()
}

function scheduleSync() {
    cancelAnimationFrame(syncFrame)
    syncFrame = requestAnimationFrame(sync)
}

// A panel that the drag makes narrower than this inset closes.
const inset = (width: number) => Math.min(Math.max(width * 0.22, 160), 288)

function moveTo(position: number) {
    const width = container.value?.clientWidth ?? 0

    if (width === 0) {
        return
    }

    const edge = inset(width)
    collapsed.value = position < edge ? 'first' : position > width - edge ? 'second' : null

    if (collapsed.value === null) {
        ratio.value = position / width
    }

    apply()
}

function drag(event: PointerEvent) {
    if (dragging.value && container.value !== null) {
        moveTo(event.clientX - container.value.getBoundingClientRect().left)
    }
}

function startDrag(event: PointerEvent) {
    dragging.value = true
    ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
}

function stepBy(change: number) {
    const width = container.value?.clientWidth ?? 0
    const current =
        collapsed.value === 'first'
            ? inset(width)
            : collapsed.value === 'second'
              ? width - inset(width)
              : (ratio.value ?? measuredRatio()) * width

    moveTo(current + change * width)
}

onMounted(() => {
    const element = container.value!
    // A panel shows or hides when its class changes, or when the view adds or removes it.
    mutations = new MutationObserver(scheduleSync)
    mutations.observe(element, {
        attributes: true,
        attributeFilter: ['class'],
        childList: true,
        subtree: true,
    })
    window.addEventListener('resize', scheduleSync)
    sync()
})

onBeforeUnmount(() => {
    cancelAnimationFrame(syncFrame)
    mutations?.disconnect()
    window.removeEventListener('resize', scheduleSync)
})
</script>

<template>
    <component :is="as" ref="container" class="panel-split" :class="{ 'is-dragging': dragging }">
        <slot />
        <div
            v-if="pair"
            class="panel-divider"
            data-testid="panel-divider"
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize panels"
            :aria-valuenow="valueNow"
            aria-valuemin="0"
            aria-valuemax="100"
            tabindex="0"
            :style="{ left: `${dividerLeft}px` }"
            @pointerdown.prevent="startDrag"
            @pointermove="drag"
            @pointerup="dragging = false"
            @pointercancel="dragging = false"
            @keydown.left.prevent="stepBy(-0.04)"
            @keydown.right.prevent="stepBy(0.04)"
            @keydown.home.prevent="moveTo(0)"
            @keydown.end.prevent="moveTo(container?.clientWidth ?? 0)"
        ></div>
    </component>
</template>

<style scoped lang="scss">
.panel-split {
    position: relative;

    &.is-dragging {
        cursor: col-resize;
        user-select: none;
    }
}

.panel-divider {
    position: absolute;
    top: 0;
    bottom: 0;
    z-index: 3;
    display: none;
    width: $space-4;
    cursor: col-resize;
    touch-action: none;

    @include bp-md-tablet {
        display: block;
    }

    &::after {
        position: absolute;
        top: 50%;
        left: 50%;
        width: 3px;
        height: 3rem;
        content: '';
        background: $color-ink-alpha-16;
        border-radius: 999px;
        transform: translate(-50%, -50%);
        transition:
            background-color 140ms ease,
            height 140ms ease;
    }

    &:hover::after,
    &:focus-visible::after,
    .is-dragging > &::after {
        height: 4.5rem;
        background: $color-signal-light;
    }

    &:focus-visible {
        outline: none;
    }
}
</style>
