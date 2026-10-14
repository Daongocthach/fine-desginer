import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'
import { useFieldError } from '@/common/components/form'
import { Button } from '@/common/components/ui/button'
import { FormField } from '@/common/components/ui/form-field'
import { Input } from '@/common/components/ui/input'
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
    <form
      className="rounded-md border border-border bg-card p-3 space-y-2 shadow-2xs"
      onSubmit={(event) => void onSubmit(event)}
      noValidate
    >
      <span className="text-xs font-semibold text-foreground">{t('ioBrowser.createProjectTag')}</span>
      <FormField
        label={t('ioBrowser.tagName')}
        htmlFor="right-tag-name"
        error={fieldError(errors.name)}
        errorId="right-tag-name-error"
      >
        <div className="flex gap-2">
          <Input
            id="right-tag-name"
            placeholder={t('ioBrowser.tagNamePlaceholder')}
            maxLength={TAG_NAME_MAX_LENGTH}
            aria-invalid={errors.name ? true : undefined}
            aria-describedby={errors.name ? 'right-tag-name-error' : undefined}
            className="h-8 text-xs flex-1 font-mono"
            {...register('name')}
          />
          <Button type="submit" size="sm" disabled={pending || !name.trim()} className="h-8 px-3 text-xs shrink-0">
            {pending ? t('ioBrowser.creatingTag') : t('ioBrowser.createTagBtn')}
          </Button>
        </div>
      </FormField>
    </form>
  )
}
