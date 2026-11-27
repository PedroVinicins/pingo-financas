<script setup lang="ts">
import { reactive, ref } from 'vue'
import { FileUp, ShieldCheck } from 'lucide-vue-next'
import type { DigitalWalletItemKind, NewDigitalWalletItemInput } from '../types/finance'
import AppModal from './AppModal.vue'

const props = withDefaults(defineProps<{ busy?: boolean; saveError?: string }>(), { busy: false, saveError: '' })
const emit = defineEmits<{ close: []; save: [input: NewDigitalWalletItemInput] }>()
const error = ref('')
const reading = ref(false)
const form = reactive({
  kind: 'ticket' as DigitalWalletItemKind,
  title: '',
  issuer: '',
  notes: '',
  qrValue: '',
  fileName: null as string | null,
  mimeType: null as string | null,
  fileDataUrl: null as string | null,
  expiresAt: '',
})
const allowed = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])

const kinds: { id: DigitalWalletItemKind; label: string }[] = [
  { id: 'ticket', label: 'Ingresso' },
  { id: 'document', label: 'Documento' },
  { id: 'qr_code', label: 'QR' },
]

function pickFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  error.value = ''
  if (!allowed.has(file.type)) { error.value = 'Use uma imagem JPG, PNG, WebP ou um PDF.'; input.value = ''; return }
  if (file.size > 3 * 1024 * 1024) { error.value = 'O arquivo deve ter no máximo 3 MB.'; input.value = ''; return }
  reading.value = true
  const reader = new FileReader()
  reader.onload = () => {
    form.fileName = file.name
    form.mimeType = file.type
    form.fileDataUrl = String(reader.result)
    reading.value = false
  }
  reader.onerror = () => { error.value = 'Não foi possível ler este arquivo.'; reading.value = false }
  reader.readAsDataURL(file)
}
function submit() {
  if (props.busy || reading.value) return
  if (!form.title.trim()) { error.value = 'Dê um nome para este item.'; return }
  emit('save', {
    kind: form.kind,
    title: form.title.trim(),
    issuer: form.issuer.trim(),
    notes: form.notes.trim(),
    qrValue: form.qrValue.trim() || null,
    fileName: form.fileName,
    mimeType: form.mimeType,
    fileDataUrl: form.fileDataUrl,
    expiresAt: form.expiresAt || null,
  })
}
</script>

<template>
  <AppModal
    as="form"
    aria-labelledby="digital-wallet-title"
    variant="stacked"
    grabber
    footer-sticky
    root-class="z-[90]"
    panel-class="sm:max-w-lg"
    :closeable="!busy"
    @close="emit('close')"
    @submit="submit"
  >
    <!-- Header iOS: Cancelar | Carteira ao vivo | Salvar -->
    <template #header>
      <button
        type="button"
        :disabled="busy"
        class="text-[15px] font-normal text-brand disabled:opacity-40"
        @click="emit('close')"
      >
        Cancelar
      </button>
      <h2 id="digital-wallet-title" class="text-[17px] font-semibold text-ink">Carteira ao vivo</h2>
      <button
        type="submit"
        :disabled="busy || reading"
        class="text-[15px] font-semibold text-brand disabled:opacity-40"
      >
        Salvar
      </button>
    </template>

    <!-- Corpo rolável -->
    <div class="grid gap-6 px-4 pb-6 pt-2">
      <!-- Seletor segmentado de tipo -->
      <section>
        <div class="grid grid-cols-3 gap-1 rounded-[14px] bg-muted p-1">
          <button
            v-for="kind in kinds"
            :key="kind.id"
            type="button"
            class="min-h-11 rounded-[10px] px-2 text-[13px] font-semibold transition"
            :class="form.kind === kind.id ? 'bg-surface text-ink shadow-sm' : 'text-subtle'"
            @click="form.kind = kind.id"
          >
            {{ kind.label }}
          </button>
        </div>
      </section>

      <!-- Área de upload -->
      <section>
        <label class="flex min-h-32 cursor-pointer flex-col items-center justify-center gap-2 rounded-[20px] border-2 border-dashed border-line bg-canvas px-4 py-6 text-center transition hover:border-brand">
          <FileUp :size="26" class="text-brand" />
          <strong class="text-[15px] font-semibold text-ink">
            {{ reading ? 'Lendo arquivo…' : form.fileName || 'Escolher foto ou PDF' }}
          </strong>
          <span class="text-[12px] text-subtle">JPG, PNG, WebP ou PDF · até 3 MB</span>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            class="sr-only"
            :disabled="busy || reading"
            @change="pickFile"
          />
        </label>

        <!-- Prévia da imagem escolhida -->
        <div
          v-if="form.fileDataUrl && form.mimeType?.startsWith('image/')"
          class="relative mt-3 aspect-[1.586/1] overflow-hidden rounded-[20px] bg-ink"
        >
          <img :src="form.fileDataUrl" alt="Prévia da capa" class="absolute inset-0 size-full object-cover" />
          <span class="absolute inset-0 bg-gradient-to-t from-ink/70 via-ink/20 to-ink/10"></span>
          <span class="absolute inset-x-4 bottom-4 truncate text-sm font-semibold text-white">
            {{ form.title || 'Prévia do cartão ao vivo' }}
          </span>
        </div>
      </section>

      <!-- Lista agrupada: dados -->
      <section>
        <div class="overflow-hidden rounded-[20px] bg-surface">
          <label class="flex items-center gap-3 border-b border-line px-4 py-3">
            <span class="w-28 shrink-0 text-[15px] text-ink">Título</span>
            <input
              v-model="form.title"
              maxlength="100"
              placeholder="Show · Arena"
              class="min-w-0 flex-1 bg-transparent text-right text-[15px] text-ink placeholder:text-subtle focus:outline-none"
            />
          </label>
          <label class="flex items-center gap-3 border-b border-line px-4 py-3">
            <span class="w-28 shrink-0 text-[15px] text-ink">Emissor</span>
            <input
              v-model="form.issuer"
              maxlength="100"
              placeholder="Ticketmaster"
              class="min-w-0 flex-1 bg-transparent text-right text-[15px] text-ink placeholder:text-subtle focus:outline-none"
            />
          </label>
          <label class="flex items-center gap-3 border-b border-line px-4 py-3">
            <span class="w-28 shrink-0 text-[15px] text-ink">Valor do QR</span>
            <input
              v-model="form.qrValue"
              maxlength="2000"
              placeholder="ABC-2026-0042"
              class="min-w-0 flex-1 bg-transparent text-right text-[15px] text-ink placeholder:text-subtle focus:outline-none"
            />
          </label>
          <label class="flex items-center gap-3 border-b border-line px-4 py-3">
            <span class="w-28 shrink-0 text-[15px] text-ink">Validade</span>
            <input
              v-model="form.expiresAt"
              type="date"
              class="min-w-0 flex-1 bg-transparent text-right text-[15px] text-ink focus:outline-none"
            />
          </label>
          <label class="flex items-start gap-3 px-4 py-3">
            <span class="w-28 shrink-0 pt-0.5 text-[15px] text-ink">Notas</span>
            <textarea
              v-model="form.notes"
              maxlength="500"
              rows="2"
              placeholder="Portão 3"
              class="min-w-0 flex-1 resize-none bg-transparent text-right text-[15px] text-ink placeholder:text-subtle focus:outline-none"
            ></textarea>
          </label>
        </div>
      </section>

      <!-- Aviso de privacidade -->
      <div class="flex gap-3 rounded-[16px] bg-warning/10 p-4 text-[13px] leading-relaxed text-ink">
        <ShieldCheck :size="18" class="mt-0.5 shrink-0 text-warning" />
        <p>O arquivo fica somente neste dispositivo. O Pingo não valida identidade nem substitui o documento original.</p>
      </div>

      <!-- Erro -->
      <p
        v-if="error || saveError"
        class="rounded-[12px] bg-danger-soft p-3 text-[13px] font-medium text-danger"
        role="alert"
      >
        {{ error || saveError }}
      </p>
    </div>

    <!-- Rodapé sticky -->
    <template #footer>
      <button
        type="submit"
        :disabled="reading || busy"
        class="min-h-12 w-full rounded-[14px] bg-brand px-5 text-[15px] font-semibold text-white transition hover:bg-brand-pressed disabled:cursor-wait disabled:opacity-50"
      >
        {{ busy ? 'Salvando…' : 'Salvar na carteira' }}
      </button>
    </template>
  </AppModal>
</template>