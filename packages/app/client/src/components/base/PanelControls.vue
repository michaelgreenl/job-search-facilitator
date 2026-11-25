<!--
    The icon controls of a panel. Put them in the top row of the panel heading.
    When the panel shows its back button, they go to the right end of the row of that button.
-->
<template>
    <div class="panel-controls">
        <slot />
    </div>
</template>

<style scoped lang="scss">
// A control is taller than the text of its row. The margin keeps the height of the row.
$row-height: 1rem;
$control-size: 2rem;

.panel-controls {
    display: flex;
    flex: 0 0 auto;
    gap: $space-2;
    align-items: center;
    margin-block: calc(($row-height - $control-size) / 2);
    margin-left: auto;
}

// BasePanel sets these classes. The offsets are the padding of the panel.
.has-back .panel-controls {
    position: absolute;
    top: $space-5;
    right: $space-5;
    height: $row-height;
    margin-block: 0;
}

@include bp-md-tablet {
    .back-mobile-only .panel-controls {
        position: static;
        height: auto;
        margin-block: calc(($row-height - $control-size) / 2);
    }
}
</style>
