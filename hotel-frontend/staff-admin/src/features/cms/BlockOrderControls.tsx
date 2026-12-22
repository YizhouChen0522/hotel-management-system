import type { DragEvent } from 'react'
import type { BuilderBlock } from '../../types/cms-builder'
import { useBuilderText } from './builder-messages'

type Props = {
  blocks: BuilderBlock[]
  onChange: (blocks: BuilderBlock[]) => void
}

export function BlockOrderControls({ blocks, onChange }: Props) {
  const t = useBuilderText()
  const label = (type: BuilderBlock['type']) => t(type === 'TEXT' ? 'text' : type === 'IMAGE' ? 'image' : 'video')
  function move(sourceId: string, targetId: string) {
    const sourceIndex = blocks.findIndex((block) => block.id === sourceId)
    const targetIndex = blocks.findIndex((block) => block.id === targetId)
    if (sourceIndex < 0 || targetIndex < 0 || sourceIndex === targetIndex) return

    const ordered = [...blocks]
    const [moved] = ordered.splice(sourceIndex, 1)
    ordered.splice(targetIndex, 0, moved)
    onChange(ordered)
  }

  function startDrag(event: DragEvent<HTMLLIElement>, id: string) {
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', id)
  }

  function drop(event: DragEvent<HTMLLIElement>, targetId: string) {
    event.preventDefault()
    move(event.dataTransfer.getData('text/plain'), targetId)
  }

  if (blocks.length < 2) return null

  return <section className="builder-order-controls" aria-label={t('order')}>
    <p>{t('orderHelp')}</p>
    <ol>
      {blocks.map((block, index) => <li
        key={block.id}
        draggable
        onDragStart={(event) => startDrag(event, block.id)}
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => drop(event, block.id)}
      >
        <span className="builder-order-label">{index + 1}. {label(block.type)}</span>
        <button type="button" disabled={index === 0}
          onClick={() => move(block.id, blocks[index - 1].id)}
          aria-label={`${t('up')} ${label(block.type)} ${t('block')}`}>↑</button>
        <button type="button" disabled={index === blocks.length - 1}
          onClick={() => move(block.id, blocks[index + 1].id)}
          aria-label={`${t('down')} ${label(block.type)} ${t('block')}`}>↓</button>
      </li>)}
    </ol>
  </section>
}
