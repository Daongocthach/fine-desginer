import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useTranslation } from 'react-i18next'
import { Check } from 'lucide-react'
import { z } from 'zod'
import { useFieldError } from '@/common/components/form'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { Spinner } from '@/common/components/ui/spinner'
import { toast } from '@/common/components/ui/sonner'
import { useCreateTag } from '@/features/tags/hooks'
import { getErrorMessage } from '@/services/api'
import { requiredText } from '@/utils/schema.utils'
import type { OpcUaBrowseNode } from '../../types'
import { nodeDisplayName, TAG_NAME_MAX_LENGTH, tagPayloadFromNode } from '../../utils/opc-ua.utils'

const tagNameSchema = z.object({ name: requiredText(TAG_NAME_MAX_LENGTH) })
type TagNameFormValues = z.input<typeof tagNameSchema>

interface CreateTagFromNodeFormProps {
  node: OpcUaBrowseNode
  projectId: string
  onCreated?: () => void
  datasourceId: string
}

/** Creates a project tag bound to the selected OPC UA variable. Mount with `key={node.nodeId}`. */
export function CreateTagFromNodeForm({ node, projectId, datasourceId, onCreated }: CreateTagFromNodeFormProps) {
  const { t } = useTranslation()
  const fieldError = useFieldError()
  const createTag = useCreateTag()
  const {
    control,
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<TagNameFormValues>({
    resolver: zodResolver(tagNameSchema),
    defaultValues: { name: nodeDisplayName(node) },
  })
  const name = useWatch({ control, name: 'name' })

  const onSubmit = handleSubmit(async (values) => {
    try {
      await createTag.mutateAsync(tagPayloadFromNode(node, values.name, projectId, datasourceId))
      toast.success(t('ioBrowser.tagCreated', { name: values.name }))
      onCreated?.()
    } catch (error) {
      toast.error(getErrorMessage(error, t('ioBrowser.tagCreateFailed')))
    }
  })

  const pending = isSubmitting || createTag.isPending
  return (
    <form className="space-y-1.5" onSubmit={(event) => void onSubmit(event)} noValidate>
      <div className="flex items-center gap-1.5">
        <Input
          id="right-tag-name"
          aria-label={t('ioBrowser.tagName')}
          placeholder={t('ioBrowser.tagNamePlaceholder')}
          maxLength={TAG_NAME_MAX_LENGTH}
          autoFocus
          aria-invalid={errors.name ? true : undefined}
          aria-describedby={errors.name ? 'right-tag-name-error' : undefined}
          className="h-8 font-mono text-xs"
          {...register('name')}
        />
        <Button
          type="submit"
          size="icon-sm"
          disabled={pending || !name.trim()}
          aria-busy={pending}
          aria-label={pending ? t('ioBrowser.creatingTag') : t('ioBrowser.createTagBtn')}
          className="shrink-0"
        >
          {pending ? <Spinner className="size-4" /> : <Check className="size-4" aria-hidden="true" />}
        </Button>
      </div>
      {errors.name && (
        <p id="right-tag-name-error" role="alert" className="px-1 text-2xs text-destructive">
          {fieldError(errors.name)}
        </p>
      )}
    </form>
  )
}
