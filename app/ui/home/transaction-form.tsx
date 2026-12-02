'use client'

import {
  CSSProperties,
  startTransition,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { useFormStatus } from 'react-dom'
import toast, { type ToastOptions } from 'react-hot-toast'
import {
  PiCamera,
  PiCameraFill,
  PiImageFill,
  PiReceiptFill,
  PiUploadFill,
  PiXCircleFill,
} from 'react-icons/pi'
import { useDebounce, useLocalStorage } from 'react-use'
import type { UseDebounceReturn } from 'react-use/lib/useDebounce'

import {
  Accordion,
  AccordionItem,
  Badge,
  Button,
  Card,
  CardBody,
  DatePicker,
  Image,
  Input,
  Kbd,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  Select,
  Selection,
  SelectItem,
  SelectSection,
  Spacer,
  Switch,
  Tab,
  Tabs,
  useDisclosure,
} from '@heroui/react'
import {
  type DateValue,
  getLocalTimeZone,
  parseDate,
  today,
} from '@internationalized/date'
import { useTheme } from '@wrksz/themes/client'
import Compressor from 'compressorjs'
import { AnimatePresence, motion } from 'framer-motion'
import { haptic } from 'ios-haptics'

import { LOCAL_STORAGE_KEY } from '@/config/constants/local-storage'
import {
  DEFAULT_CATEGORY,
  DEFAULT_ICON_SIZE,
  IS_PROD,
} from '@/config/constants/main'
import { MOTION_LIST } from '@/config/constants/motion'
import { DATE_REGEXP, URL_REGEXP } from '@/config/constants/regexp'
import { getResolvedToastCfg, TOAST_DURATION } from '@/config/constants/toast'

import {
  getAmountAI,
  getAnalyzedReceiptAI,
  getCategoryItemNameAI,
  getTransactionTypeAI,
} from '@/app/lib/actions'

import {
  AMOUNT_LENGTH,
  capitalizeFirstLetter,
  cn,
  filterStrArrayByRegExp,
  findApproxCategoryByValue,
  formatAmount,
  getAIErrorMessage,
  getBooleanFromLocalStorage,
  getCategoryItemNames,
  getFormattedAmountState,
  getFormattedCurrency,
  isValidArrayWithKeys,
  pluralize,
  removeFromLocalStorage,
  setInLocalStorage,
  uniqueArray,
} from '../../lib/helpers'
import type {
  TCategories,
  TCurrency,
  TReceipt,
  TReceiptState,
  TTransaction,
} from '../../lib/types'
import AILogo from '../ai-logo'
import { HoverableElement } from '../hoverables'
import InfoText from '../info-text'
import LimitToast from '../limit-toast'

const ACCORDION_ITEM_KEY = 'Form'
const TAB_KEY = {
  CAMERA: 'camera',
  IMAGE: 'image',
}

const getReceiptDate = (value?: string) => {
  if (!value || !DATE_REGEXP.test(value)) return null

  try {
    const parsedDate = parseDate(value)

    return parsedDate.compare(today(getLocalTimeZone())) <= 0
      ? parsedDate
      : null
  } catch {
    return null
  }
}

type TProps = {
  currency: TCurrency
  userCategories: TCategories[]
  isAiFeaturesEnabled: boolean
}

function TransactionForm({
  currency,
  userCategories,
  isAiFeaturesEnabled,
}: TProps) {
  const { pending } = useFormStatus()
  const { theme } = useTheme()
  const [isExpanded, setIsExpanded] = useState(false)
  const [isSwitchedOn, setIsSwitchedOn] = useState(false)
  const [description, setDescription] = useState('')
  const [amount, setAmount] = useState('')
  // Image-related states
  const {
    isOpen: isOpenImageModal,
    onOpen: onOpenImageModal,
    onOpenChange: onOpenChangeImageModal,
    onClose: onCloseImageModal,
  } = useDisclosure()
  const [date, setDate] = useState<DateValue | null>(today(getLocalTimeZone()))
  const [isReceiptDateAIValid, setIsReceiptDateAIValid] = useState(false)
  const [imageSrcs, setImageSrcs] = useState<
    NonNullable<TTransaction['images']>
  >(['', '', ''])
  const [selectedTab, setSelectedTab] = useState(TAB_KEY.CAMERA)
  // Receipt AI-related states
  const [
    receiptAIDataLocalStorageRaw,
    setReceiptAIDataLocalStorage,
    rmReceiptAIDataLocalStorage,
  ] = useLocalStorage(LOCAL_STORAGE_KEY.AI_RECEIPT_DATA)
  const isValidReceiptAIDataLocalStorage = isValidArrayWithKeys(
    receiptAIDataLocalStorageRaw,
    ['description', 'amount'] satisfies readonly (keyof TReceiptState)[],
  )
  const receiptAIDataLocalStorage = isValidReceiptAIDataLocalStorage
    ? (receiptAIDataLocalStorageRaw as TReceiptState[])
    : []
  const [receiptAIData, setReceiptAIData] = useState<TReceiptState[]>(
    receiptAIDataLocalStorage,
  )
  const hasReceiptAIData = receiptAIData.length > 0
  const [currReceiptAIDataIdx, setCurrReceiptAIDataIdx] = useState(0)
  const [hasCurrOrPrevReceiptAIData, setHasCurrOrPrevReceiptAIData] =
    useState(false)
  const [
    attemptResumeAIReceiptData,
    setAttemptResumeAIReceiptData,
    rmAttemptResumeAIReceiptData,
  ] = useLocalStorage(LOCAL_STORAGE_KEY.ATTEMPT_RESUME_AI_RECEIPT_DATA, 0)
  const isValidAttemptResumeAIReceiptData =
    typeof attemptResumeAIReceiptData === 'number' &&
    [0, 1, 2].includes(attemptResumeAIReceiptData)
  const isAutoSubmitReceiptAIData = getBooleanFromLocalStorage(
    LOCAL_STORAGE_KEY.IS_AUTO_SUBMIT,
  )
  const resumeToastShownRef = useRef(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const submitBtnRef = useRef<HTMLButtonElement>(null)
  // AI-related states
  const [isLoadingAIData, setIsLoadingAIData] = useState(false)
  const [isAmountAIValid, setIsAmountAIValid] = useState(false)
  const [isTransactionTypeAIValid, setIsTransactionTypeAIValid] =
    useState(false)
  const [categoryItemNameAI, setCategoryItemNameAI] = useState('')
  const trimmedDescription = description.trim()
  // Memoized values
  const validImageSrcs = useMemo(() => {
    return uniqueArray(filterStrArrayByRegExp(imageSrcs, URL_REGEXP))
  }, [imageSrcs])
  const approxCategoryItemName = useMemo(
    () =>
      findApproxCategoryByValue(trimmedDescription, userCategories)?.item.name,
    [trimmedDescription, userCategories],
  )
  const isCategoryItemNameAIValid = useMemo(
    () => getCategoryItemNames(userCategories).includes(categoryItemNameAI),
    [categoryItemNameAI, userCategories],
  )
  const categoryItemName = useMemo(() => {
    if (isCategoryItemNameAIValid) return categoryItemNameAI
    if (approxCategoryItemName) return approxCategoryItemName

    return DEFAULT_CATEGORY
  }, [isCategoryItemNameAIValid, categoryItemNameAI, approxCategoryItemName])
  const newCategoryState = useMemo(
    () => new Set([categoryItemName]),
    [categoryItemName],
  )
  const [category, setCategory] = useState<Selection>(newCategoryState)
  // Synchronize category state with derived value
  useEffect(() => setCategory(newCategoryState), [newCategoryState])
  const categoryName = Array.from(category)[0]?.toString()
  useEffect(() => {
    if (categoryName && categoryName !== DEFAULT_CATEGORY) {
      setInLocalStorage(LOCAL_STORAGE_KEY.SELECTED_CATEGORY_NAME, categoryName)
    }

    return () =>
      removeFromLocalStorage(LOCAL_STORAGE_KEY.SELECTED_CATEGORY_NAME)
  }, [categoryName])

  const onImageChange = (index: number, value: string) => {
    const updated = [...imageSrcs]
    updated[index] = value
    // Remove trailing empty inputs beyond 3
    while (updated.length > 3 && updated[updated.length - 1].trim() === '') {
      updated.pop()
    }
    // If first 3 inputs are filled, add one more (up to 5)
    const firstThreeFilled = updated.slice(0, 3).every((v) => v.trim() !== '')
    if (firstThreeFilled && updated.length < 5) {
      updated.push('')
    }
    setImageSrcs(updated)
  }

  const onDeleteImage = (idx: number) => {
    setImageSrcs((prev) => {
      const newImages = [...prev]
      newImages.splice(idx, 1)
      newImages.push('')

      return newImages
    })
  }

  const resumeToastId = 'resume'
  const autoProcessingToastId = 'auto-processing'
  const receiptProcessingToastId = 'receipt-processing'

  const resetAllStates = useCallback(() => {
    setIsSwitchedOn(false)
    // setIsExpanded(false)
    setAmount('')
    setDescription('')
    setIsLoadingAIData(false)
    setIsAmountAIValid(false)
    setIsTransactionTypeAIValid(false)
    setCategoryItemNameAI('')
    setCategory(new Set([DEFAULT_CATEGORY]))
    if (hasCurrOrPrevReceiptAIData) setReceiptAIData([])
    setImageSrcs(['', '', ''])
    setDate(today(getLocalTimeZone()))
    setIsReceiptDateAIValid(false)
  }, [hasCurrOrPrevReceiptAIData])

  const resetAIRelatedStates = useCallback(() => {
    setIsAmountAIValid(false)
    setIsTransactionTypeAIValid(false)
    setIsSwitchedOn(false)
    if (!hasReceiptAIData) setAmount('')
    setCategoryItemNameAI('')
  }, [hasReceiptAIData])

  const getReceiptAIData = useCallback(
    async (compressedFile: File) => {
      if (!isAiFeaturesEnabled) return

      toast.loading('Analyzing receipt...', { id: receiptProcessingToastId })

      try {
        const res = await getAnalyzedReceiptAI(compressedFile)
        toast.success('Receipt analyzed.', { id: receiptProcessingToastId })

        const parsedRes: TReceipt[] = JSON.parse(res)
        const modifiedReceiptData = parsedRes
          .filter((item) => Number.isFinite(item.amount) && item.amount > 0)
          .map((item) => ({
            ...item,
            date: typeof item.date === 'string' ? item.date : '',
            amount: getFormattedCurrency(item.amount, false),
          }))

        setReceiptAIData(modifiedReceiptData)
        setReceiptAIDataLocalStorage(modifiedReceiptData)
        if (modifiedReceiptData.length > 0) {
          setDescription(modifiedReceiptData[0].description)
          setAmount(modifiedReceiptData[0].amount)
          const receiptDate = getReceiptDate(modifiedReceiptData[0].date)
          setDate(receiptDate ?? today(getLocalTimeZone()))
          setIsReceiptDateAIValid(Boolean(receiptDate))
        } else {
          setTimeout(() => {
            haptic.error()
            toast.error('Not a valid receipt.')
            setHasCurrOrPrevReceiptAIData(false)
          }, TOAST_DURATION)
        }
      } catch (err) {
        toast.error(getAIErrorMessage(err, 'Failed to analyze receipt.'), {
          id: receiptProcessingToastId,
        })
      }
    },
    [
      isAiFeaturesEnabled,
      setAmount,
      setDescription,
      setHasCurrOrPrevReceiptAIData,
      setReceiptAIData,
      setReceiptAIDataLocalStorage,
    ],
  )

  const processReceiptFile = useCallback(
    async (targetFile: File) => {
      if (!isAiFeaturesEnabled) return

      onCloseImageModal()
      setImageSrcs(['', '', ''])

      toast.dismiss(resumeToastId)
      toast.loading('Preparing receipt...', { id: receiptProcessingToastId })

      try {
        let processedFile: File | Blob = targetFile

        // Convert HEIC to jpeg
        if (targetFile.type === 'image/heic') {
          toast.loading('Converting receipt...', {
            id: receiptProcessingToastId,
          })
          const heic2any = (await import('heic2any')).default

          const convertedBlob = await heic2any({
            blob: targetFile,
            toType: 'image/jpeg',
          })

          processedFile = new File(
            [convertedBlob as Blob],
            targetFile.name.replace(/\.\w+$/, '.jpg'),
            { type: 'image/jpeg' },
          )
        }

        // Compress after showing progress so large iPhone photos do not appear stuck.
        toast.loading('Preparing receipt...', { id: receiptProcessingToastId })
        new Compressor(processedFile, {
          quality: 0.8,
          maxWidth: 800,
          maxHeight: 800,
          convertSize: 1000000,
          checkOrientation: false,
          success: (compressedFile: File) => {
            void getReceiptAIData(compressedFile)
            setHasCurrOrPrevReceiptAIData(true)
            setAttemptResumeAIReceiptData(0)
          },
          error: (err) => {
            toast.error(getAIErrorMessage(err, 'Failed to prepare receipt.'), {
              id: receiptProcessingToastId,
            })
          },
        })
      } catch (err) {
        toast.error(getAIErrorMessage(err, 'Failed to prepare receipt.'), {
          id: receiptProcessingToastId,
        })
      }
    },
    [
      getReceiptAIData,
      isAiFeaturesEnabled,
      onCloseImageModal,
      setAttemptResumeAIReceiptData,
      setHasCurrOrPrevReceiptAIData,
    ],
  )

  const onUploadReceipt = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) void processReceiptFile(file)
    e.target.value = ''
  }

  useEffect(() => {
    if (
      !isOpenImageModal ||
      !isAiFeaturesEnabled ||
      selectedTab !== TAB_KEY.CAMERA
    ) {
      return
    }

    const onPaste = (event: ClipboardEvent) => {
      const imageItem = Array.from(event.clipboardData?.items ?? []).find(
        (item) => item.type.startsWith('image/'),
      )
      const imageFile = imageItem?.getAsFile()
      if (!imageFile) return

      event.preventDefault()
      void processReceiptFile(imageFile)
    }

    window.addEventListener('paste', onPaste)

    return () => window.removeEventListener('paste', onPaste)
  }, [isOpenImageModal, isAiFeaturesEnabled, processReceiptFile, selectedTab])

  const onSubmitReceiptAIDataTransaction = useCallback(() => {
    const nextIndex = currReceiptAIDataIdx + 1
    const progressPercentage = Number(
      ((nextIndex / receiptAIData.length) * 100).toFixed(2),
    )

    if (isAutoSubmitReceiptAIData) {
      toast.dismiss(autoProcessingToastId)
      toast(
        () => {
          return (
            <div className='text-center'>
              <div className='flex flex-col justify-center gap-2'>
                <p>Auto processing...</p>
                <div className='bg-content1 relative h-2 overflow-hidden rounded-full'>
                  <div
                    className='animate-pulse-fast bg-success h-full rounded-full transition-all duration-250'
                    style={{
                      width: `${progressPercentage}%`,
                    }}
                  ></div>
                </div>
                <div>{`${Math.round(progressPercentage)}%`}</div>
              </div>
            </div>
          )
        },
        {
          style: getResolvedToastCfg(theme, 'style') as CSSProperties,
          duration: Infinity,
          position: 'top-center',
          id: autoProcessingToastId,
        },
      )
    }

    if (nextIndex < receiptAIData.length) {
      startTransition(() => {
        toast.loading(
          `${nextIndex}/${receiptAIData.length} transactions added.`,
        )
        setReceiptAIDataLocalStorage(receiptAIData.slice(nextIndex))
        setCurrReceiptAIDataIdx(nextIndex)
        setDescription(receiptAIData[nextIndex].description)
        setAmount(receiptAIData[nextIndex].amount)
        const receiptDate = getReceiptDate(receiptAIData[nextIndex].date)
        if (receiptDate) {
          setDate(receiptDate)
          setIsReceiptDateAIValid(true)
        } else {
          setDate(today(getLocalTimeZone()))
          setIsReceiptDateAIValid(false)
        }
      })
    } else {
      haptic()
      toast.success(
        `${receiptAIData.length}/${receiptAIData.length} ${pluralize(receiptAIData.length, 'transaction', 'transactions')} added.`,
      )

      queueMicrotask(() => {
        if (isAutoSubmitReceiptAIData) {
          setTimeout(() => {
            toast.success('Done.', {
              id: autoProcessingToastId,
              duration: TOAST_DURATION,
            })
          }, TOAST_DURATION)
        }

        setTimeout(() => {
          haptic.confirm()
          toast.success('All transactions added.')
        }, TOAST_DURATION)

        startTransition(() => {
          setHasCurrOrPrevReceiptAIData(false)
          setCurrReceiptAIDataIdx(0)
          rmReceiptAIDataLocalStorage()
          resetAllStates()
        })
      })
    }
  }, [
    currReceiptAIDataIdx,
    receiptAIData,
    resetAllStates,
    rmReceiptAIDataLocalStorage,
    setReceiptAIDataLocalStorage,
    isAutoSubmitReceiptAIData,
    theme,
  ])

  const getCompletionAIData = useCallback(
    async (
      categories: TCategories[],
      userPrompt: string,
    ): Promise<UseDebounceReturn | undefined> => {
      if (!isAiFeaturesEnabled) return [() => null, () => undefined]

      if (!trimmedDescription) {
        resetAIRelatedStates()

        return [() => null, () => undefined]
      }

      setIsLoadingAIData(true)
      resetAIRelatedStates()

      try {
        const [categoryItemNameAI, amountAI, transactionTypeAI] =
          await Promise.all([
            getCategoryItemNameAI(categories, userPrompt),
            !hasReceiptAIData
              ? getAmountAI(currency.code, userPrompt)
              : Promise.resolve(''),
            getTransactionTypeAI(userPrompt),
          ])

        setCategoryItemNameAI(categoryItemNameAI)

        const rawAmountAI = formatAmount(amountAI)
        if (
          !isNaN(Number(rawAmountAI)) &&
          rawAmountAI.length <= AMOUNT_LENGTH &&
          !hasReceiptAIData
        ) {
          setAmount(getFormattedCurrency(rawAmountAI, false))
          setIsAmountAIValid(true)
        }

        if (transactionTypeAI === 'true') {
          setIsSwitchedOn(true)
          setIsTransactionTypeAIValid(true)
        }
      } catch (err) {
        toast.error(getAIErrorMessage(err, 'Failed to analyze completions.'))
        resetAIRelatedStates()
      } finally {
        setIsLoadingAIData(false)
      }
    },
    [
      currency,
      hasReceiptAIData,
      isAiFeaturesEnabled,
      resetAIRelatedStates,
      trimmedDescription,
    ],
  )

  // Docs https://github.com/streamich/react-use/blob/master/docs/useDebounce.md
  const [isReady, cancel] = useDebounce(
    () =>
      // In dev mode, we may get an error or bug like the one below with an empty category after successfully analyzing the receipt.
      // Error: Transaction validation failed: category: Path `category` is required.
      isAiFeaturesEnabled && IS_PROD
        ? getCompletionAIData(
            userCategories,
            capitalizeFirstLetter(trimmedDescription),
          )
        : [() => null, () => undefined],
    1000,
    [isAiFeaturesEnabled, trimmedDescription],
  )
  useEffect(() => {
    if (!isReady()) cancel()
  }, [cancel, isReady])

  const onChangeAmount = (e: React.ChangeEvent<HTMLInputElement>) => {
    getFormattedAmountState(e, setAmount)
  }

  const onExpandedChange = () => {
    haptic()
    setIsExpanded((prev) => !prev)
  }

  useDebounce(
    () => {
      const shouldTrigger =
        !isAiFeaturesEnabled ||
        !isValidReceiptAIDataLocalStorage ||
        resumeToastShownRef.current ||
        !isExpanded
      if (shouldTrigger) return

      toast(
        // May contain slightly different keys in t than ToastOptions.
        (t: ToastOptions) => {
          const isOverAttemptResumeAIReceiptData =
            attemptResumeAIReceiptData === 2

          return (
            <div className='text-center'>
              <div className='flex justify-center gap-2'>
                <p>🙋</p>
                <p>Resume previous receipt?</p>
              </div>
              <Spacer y={4} />
              <div className='flex justify-center gap-2'>
                <Button
                  variant='light'
                  onPress={() => {
                    haptic()
                    if (isValidAttemptResumeAIReceiptData) {
                      setAttemptResumeAIReceiptData((prev) => (prev ?? 0) + 1)
                    }
                    toast.dismiss(t.id)
                  }}
                >
                  Dismiss
                </Button>
                {isOverAttemptResumeAIReceiptData && (
                  <Button
                    color='danger'
                    variant='flat'
                    onPress={() => {
                      haptic()
                      rmReceiptAIDataLocalStorage()
                      rmAttemptResumeAIReceiptData()
                      toast.dismiss(t.id)
                    }}
                  >
                    <div className='flex gap-2'>
                      <p>🧨</p>
                      <p>Burn it</p>
                    </div>
                  </Button>
                )}
                <Button
                  color='primary'
                  variant='flat'
                  onPress={() => {
                    haptic()
                    setDescription(receiptAIData[0].description)
                    setAmount(receiptAIData[0].amount)
                    const receiptDate = getReceiptDate(receiptAIData[0].date)
                    setDate(receiptDate ?? today(getLocalTimeZone()))
                    setIsReceiptDateAIValid(Boolean(receiptDate))
                    setHasCurrOrPrevReceiptAIData(true)
                    toast.dismiss(t.id)
                  }}
                >
                  <div className='flex gap-2'>
                    <p>📥</p>
                    <p>Resume</p>
                  </div>
                </Button>
              </div>
              <Spacer y={2} />
              <InfoText
                text={`${receiptAIDataLocalStorage.length} ${pluralize(receiptAIDataLocalStorage.length, 'transaction', 'transactions')} remaining.`}
                withAsterisk={false}
              />
              {isOverAttemptResumeAIReceiptData && (
                <>
                  <Spacer y={1} />
                  <InfoText
                    text='Burning permanently deletes the receipt.'
                    withAsterisk={true}
                  />
                </>
              )}
            </div>
          )
        },
        {
          style: getResolvedToastCfg(theme, 'style') as CSSProperties,
          duration: Infinity,
          id: resumeToastId,
        },
      )

      resumeToastShownRef.current = true // Set flag to true after the toast is shown.
    },
    500,
    [isAiFeaturesEnabled, isExpanded],
  )

  // Auto submit START.
  const onAutoSubmitCallback = useCallback(() => {
    const shouldAutoSubmit =
      !submitBtnRef.current?.disabled &&
      !isLoadingAIData &&
      hasCurrOrPrevReceiptAIData &&
      Boolean(categoryItemNameAI)

    if (shouldAutoSubmit) {
      startTransition(() => {
        submitBtnRef.current?.click()
      })
    }
  }, [categoryItemNameAI, hasCurrOrPrevReceiptAIData, isLoadingAIData])

  const [isReadyAutoSubmit, cancelAutoSubmit] = useDebounce(
    () =>
      isAiFeaturesEnabled && IS_PROD && isAutoSubmitReceiptAIData
        ? onAutoSubmitCallback()
        : [() => null, () => undefined],
    0,
    [
      isAiFeaturesEnabled,
      isLoadingAIData,
      hasCurrOrPrevReceiptAIData,
      categoryItemNameAI,
    ],
  )

  useEffect(() => {
    if (!isReadyAutoSubmit()) cancelAutoSubmit()
  }, [cancelAutoSubmit, isReadyAutoSubmit])
  // Auto submit END.

  // Submit transaction START.
  useEffect(() => {
    if (pending) {
      // Abort useDebounce after form submit.
      startTransition(() => {
        cancel()
        if (
          isAiFeaturesEnabled &&
          hasReceiptAIData &&
          hasCurrOrPrevReceiptAIData
        ) {
          onSubmitReceiptAIDataTransaction()

          return
        }
        resetAllStates()
      })

      queueMicrotask(() => {
        if (
          !isAiFeaturesEnabled ||
          !hasReceiptAIData ||
          !hasCurrOrPrevReceiptAIData
        ) {
          haptic.confirm()
          toast.success('Transaction added.')
        }
      })
    }

    // return () => {
    //   toast.dismiss(autoProcessingToastId)
    //   toast.dismiss(resumeToastId)
    // }
  }, [
    cancel,
    onSubmitReceiptAIDataTransaction,
    hasReceiptAIData,
    pending,
    resetAllStates,
    hasCurrOrPrevReceiptAIData,
    isAiFeaturesEnabled,
  ])
  // Submit transaction END.

  const isInitialExpanded = isExpanded ? [ACCORDION_ITEM_KEY] : ['']
  const accordionTitle = isExpanded
    ? `Hide ${ACCORDION_ITEM_KEY}`
    : `Show ${ACCORDION_ITEM_KEY}`

  return (
    <>
      <>
        <Modal
          isOpen={isOpenImageModal}
          onOpenChange={onOpenChangeImageModal}
          size='lg'
        >
          <ModalContent>
            {(onCloseImageModal) => (
              <>
                <ModalHeader className='flex flex-col gap-1'>
                  <div className='flex items-center space-x-2'>
                    <PiUploadFill />
                    <span>Upload</span>
                  </div>
                </ModalHeader>

                <ModalBody className='px-3'>
                  <Tabs
                    aria-label={
                      selectedTab === TAB_KEY.CAMERA
                        ? 'Receipt Image Upload'
                        : 'Attach Image URL'
                    }
                    fullWidth
                    onSelectionChange={(tab) => {
                      haptic()
                      setSelectedTab(tab.toString())
                    }}
                    selectedKey={
                      isAiFeaturesEnabled ? selectedTab : TAB_KEY.IMAGE
                    }
                  >
                    {isAiFeaturesEnabled && (
                      <Tab
                        key={TAB_KEY.CAMERA}
                        title={
                          <div className='flex items-center space-x-2'>
                            <PiReceiptFill />
                            <span>Receipt</span>
                          </div>
                        }
                      >
                        <div className='md:text-medium flex flex-col items-center gap-2 text-center text-sm text-balance'>
                          <p>
                            Take or select a receipt photo, or paste one from
                            your clipboard to automatically fill in the
                            transaction fields
                          </p>
                          <InfoText text='Attached images will not be included.' />
                        </div>
                        <Card shadow='none'>
                          <CardBody className='flex h-[176px] items-center justify-center p-0'>
                            <input
                              type='file'
                              accept='image/*, .heic'
                              onChange={onUploadReceipt}
                              className='hidden'
                              ref={fileInputRef}
                            />
                            <Badge
                              content={<AILogo asIcon />}
                              classNames={{
                                badge:
                                  'right-0 border-0 bg-transparent cursor-pointer md:hover:opacity-hover',
                              }}
                            >
                              <Button
                                isIconOnly
                                variant='shadow'
                                size='lg'
                                onPress={() => [
                                  haptic(),
                                  fileInputRef.current?.click(),
                                ]}
                                className='bg-ai-gradient text-background'
                              >
                                <HoverableElement
                                  uKey='camera'
                                  element={
                                    <PiCamera size={DEFAULT_ICON_SIZE} />
                                  }
                                  hoveredElement={
                                    <PiCameraFill size={DEFAULT_ICON_SIZE} />
                                  }
                                  withShift={false}
                                />
                              </Button>
                            </Badge>
                          </CardBody>
                        </Card>
                      </Tab>
                    )}

                    <Tab
                      key={TAB_KEY.IMAGE}
                      title={
                        <div className='flex items-center space-x-2'>
                          <PiImageFill />
                          <span>
                            {validImageSrcs.length === 0
                              ? 'Image'
                              : `${pluralize(
                                  validImageSrcs.length,
                                  'Image',
                                  'Images',
                                )}`}
                          </span>
                        </div>
                      }
                    >
                      <div className='md:text-medium flex flex-col items-center justify-center gap-2 text-center text-sm text-balance'>
                        <p>
                          {validImageSrcs.length === 0
                            ? 'Attach image to your transaction'
                            : `Attached ${pluralize(
                                validImageSrcs.length,
                                'image',
                                'images',
                              )} to your transaction`}
                        </p>
                      </div>
                      <Card shadow='none' className='bg-transparent'>
                        <CardBody className='flex flex-col gap-4 p-0'>
                          <AnimatePresence>
                            <div className='mt-4 flex flex-wrap items-center justify-start gap-2'>
                              {validImageSrcs.map((img, idx) => (
                                <motion.div
                                  key={img}
                                  {...MOTION_LIST(idx)}
                                  className='relative inline-block'
                                >
                                  <Image
                                    src={img}
                                    alt={`Transaction image ${idx + 1}`}
                                    className='rounded-medium max-h-20 max-w-20 md:max-h-28 md:max-w-28'
                                  />
                                  <Button
                                    size='sm'
                                    isIconOnly
                                    onPress={() => [
                                      haptic(),
                                      onDeleteImage(idx),
                                    ]}
                                    className='absolute top-0 -right-1 z-10 size-6 bg-transparent'
                                  >
                                    <PiXCircleFill
                                      size={DEFAULT_ICON_SIZE}
                                      className='fill-background'
                                    />
                                  </Button>
                                </motion.div>
                              ))}
                            </div>
                            {imageSrcs.map((src, idx) => (
                              <motion.div key={idx} {...MOTION_LIST(idx)}>
                                <Input
                                  autoComplete='off'
                                  type='text'
                                  aria-label='Image URL'
                                  label={`Image ${idx + 1}`}
                                  value={src}
                                  pattern={URL_REGEXP.source}
                                  onChange={(e) =>
                                    onImageChange(idx, e.target.value)
                                  }
                                  placeholder='Paste image URL'
                                />
                              </motion.div>
                            ))}
                          </AnimatePresence>

                          <div className='mt-2 flex flex-col gap-2'>
                            <InfoText text='You may attach up to five images.' />
                          </div>
                        </CardBody>
                      </Card>
                    </Tab>
                  </Tabs>
                </ModalBody>

                <ModalFooter>
                  {selectedTab === TAB_KEY.IMAGE && (
                    <Button
                      type='submit'
                      color='danger'
                      variant='light'
                      isDisabled={validImageSrcs.length === 0}
                      onPress={() => [haptic(), setImageSrcs(['', '', ''])]}
                    >
                      Reset
                    </Button>
                  )}
                  <Button
                    variant='light'
                    onPress={() => [haptic(), onCloseImageModal()]}
                  >
                    Done
                  </Button>
                </ModalFooter>
              </>
            )}
          </ModalContent>
        </Modal>
      </>

      <LimitToast triggerBy={categoryName} userCategories={userCategories} />
      <Accordion
        isCompact
        // hideIndicator
        onExpandedChange={onExpandedChange}
        defaultExpandedKeys={isInitialExpanded}
        className='p-0'
      >
        <AccordionItem
          key={ACCORDION_ITEM_KEY}
          isCompact
          aria-label={accordionTitle}
          title={accordionTitle}
          classNames={{
            title: 'text-center cursor-pointer hover:opacity-hover ml-6',
          }}
        >
          <Badge
            isInvisible={
              !isAiFeaturesEnabled ||
              !isTransactionTypeAIValid ||
              isLoadingAIData
            }
            content={<AILogo asIcon />}
            classNames={{
              badge:
                'right-0 border-0 bg-transparent cursor-pointer md:hover:opacity-hover',
            }}
          >
            <Switch
              isDisabled={pending || isLoadingAIData}
              color='success'
              name='isIncome'
              aria-label='Income switch'
              value={isSwitchedOn ? 'true' : 'false'}
              isSelected={isSwitchedOn}
              onValueChange={(isSelected) => {
                haptic()
                setIsSwitchedOn(isSelected)
              }}
            >
              Income
            </Switch>
          </Badge>
          <input
            type='hidden'
            name='images'
            value={JSON.stringify(validImageSrcs)}
          />
          {date && (
            <input
              type='hidden'
              name='date'
              value={(() => {
                const now = new Date()
                const selected = date.toDate(getLocalTimeZone())
                selected.setHours(
                  now.getHours(),
                  now.getMinutes(),
                  now.getSeconds(),
                  now.getMilliseconds(),
                )

                return selected.toISOString()
              })()}
            />
          )}
          <Input
            isDisabled={pending}
            isRequired
            autoComplete='off'
            type='text'
            name='description'
            aria-label='Description'
            maxLength={180}
            description={
              isAiFeaturesEnabled ? (
                <div className='flex flex-wrap items-center gap-1'>
                  <div className='flex'>
                    <AILogo />
                  </div>
                  <InfoText
                    text='fills in the remaining fields.'
                    withAsterisk={false}
                  />
                </div>
              ) : undefined
            }
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            required
            size='lg'
            color={isSwitchedOn ? 'success' : 'danger'}
            placeholder={isSwitchedOn ? 'Type income...' : 'Type expense...'}
            classNames={{
              input: 'border-none focus:ring-0 placeholder:text-default-500',
              inputWrapper: 'h-16 md:h-20 my-2 px-3',
            }}
            startContent={
              <Badge
                isInvisible={validImageSrcs.length === 0}
                content={validImageSrcs.length}
                size='sm'
                className='text-foreground'
              >
                <Button
                  isIconOnly
                  onPress={() => [haptic(), onOpenImageModal()]}
                  // isDisabled={hasCurrOrPrevReceiptAIData}
                  className='bg-transparent'
                >
                  <HoverableElement
                    uKey='camera'
                    element={<PiCamera size={DEFAULT_ICON_SIZE} />}
                    hoveredElement={<PiCameraFill size={DEFAULT_ICON_SIZE} />}
                    withShift={false}
                  />
                </Button>
              </Badge>
            }
            endContent={
              <div className='w-[154px] md:w-36'>
                <Badge
                  isInvisible={
                    !isAiFeaturesEnabled || !isAmountAIValid || isLoadingAIData
                  }
                  content={<AILogo asIcon />}
                  classNames={{
                    badge:
                      'right-0 border-0 bg-transparent cursor-pointer md:hover:opacity-hover',
                  }}
                >
                  <Input
                    isRequired
                    isDisabled={pending || isLoadingAIData}
                    autoComplete='off'
                    type='text'
                    name='amount'
                    aria-label='Amount'
                    value={amount}
                    onChange={onChangeAmount}
                    required
                    onBlur={() => parseFloat(amount) === 0 && setAmount('')}
                    maxLength={AMOUNT_LENGTH + 1}
                    pattern='[\d\s,]+'
                    inputMode='decimal'
                    placeholder='0'
                    size='lg'
                    classNames={{
                      input:
                        'border-none focus:ring-0 placeholder:text-default-500 mt-0.5 text-default-500 text-center',
                      inputWrapper: 'h-12 w-full pl-3 md:px-4',
                    }}
                    endContent={
                      <div className='pointer-events-none mt-[4px] flex items-center'>
                        <span
                          className={cn(
                            'text-md',
                            parseFloat(amount) >= 1
                              ? 'text-foreground'
                              : 'text-default-500',
                          )}
                        >
                          {currency.sign}
                        </span>
                      </div>
                    }
                  />
                </Badge>
              </div>
            }
          />
          <div className='mt-1.5 grid grid-cols-[1fr_auto] items-center gap-2'>
            <div className='flex flex-col gap-4 lg:flex-row'>
              <div className='w-56'>
                <Badge
                  isInvisible={
                    !isAiFeaturesEnabled ||
                    !isCategoryItemNameAIValid ||
                    isLoadingAIData
                  }
                  content={<AILogo asIcon />}
                  classNames={{
                    badge:
                      'right-0 border-0 bg-transparent cursor-pointer md:hover:opacity-hover',
                  }}
                >
                  <Select
                    isVirtualized={false}
                    isDisabled={pending || isLoadingAIData}
                    isLoading={isLoadingAIData}
                    items={userCategories}
                    defaultSelectedKeys={[DEFAULT_CATEGORY]}
                    selectedKeys={category}
                    onSelectionChange={(keys) => {
                      haptic()
                      setCategory(keys)
                    }}
                    name='category'
                    label='Select a category'
                    className='w-56'
                    classNames={{
                      trigger:
                        'h-12 min-h-12 py-1.5 px-3 md:h-14 md:min-h-14 md:py-2',
                    }}
                  >
                    {userCategories.map((category) => (
                      <SelectSection
                        key={category.subject}
                        // showDivider={idx !== arr.length - 1}
                        title={category.subject}
                        classNames={{
                          heading:
                            'flex w-full sticky top-1 z-20 py-1.5 px-2 text-default-500 bg-background rounded-medium',
                        }}
                      >
                        {category.items.map((item) => (
                          <SelectItem
                            key={item.name}
                            endContent={
                              item.name === DEFAULT_CATEGORY && (
                                <InfoText
                                  text='Default'
                                  withAsterisk={false}
                                  withHover={false}
                                />
                              )
                            }
                          >
                            {`${item.emoji} ${item.name}`}
                          </SelectItem>
                        ))}
                      </SelectSection>
                    ))}
                  </Select>
                </Badge>
              </div>
              <div className='flex flex-col gap-4 lg:flex-row'>
                <div className='w-56'>
                  <Badge
                    isInvisible={!isAiFeaturesEnabled || !isReceiptDateAIValid}
                    content={<AILogo asIcon />}
                    classNames={{
                      badge:
                        'right-0 border-0 bg-transparent cursor-pointer md:hover:opacity-hover',
                    }}
                  >
                    <DatePicker
                      isDisabled={pending || isLoadingAIData}
                      granularity='day'
                      aria-label='Select a date'
                      label='Select a date'
                      value={date}
                      onChange={(val) => {
                        haptic()
                        setDate(val)
                        setIsReceiptDateAIValid(false)
                      }}
                      maxValue={today(getLocalTimeZone())}
                      className='w-56'
                      classNames={{
                        selectorButton: 'text-default-500',
                        inputWrapper:
                          'h-12 min-h-12 py-1.5 px-3 md:h-14 md:min-h-14 md:py-2',
                      }}
                    />
                  </Badge>
                </div>
              </div>
            </div>
            <div className='flex items-center justify-end self-center'>
              <p>
                <span className='hidden md:inline'>Press </span>
                <span className='inline md:hidden'>Tap </span>
                <Button
                  ref={submitBtnRef}
                  aria-label='Enter'
                  type='submit'
                  isDisabled={
                    !amount || amount === '0' || pending || isLoadingAIData
                  }
                  onPress={haptic}
                  className='bg-background cursor-pointer px-0'
                  size='sm'
                >
                  <Kbd keys={['enter']}>Enter</Kbd>
                </Button>
                <span className='hidden md:inline'> to Add Transaction</span>
              </p>
            </div>
          </div>
        </AccordionItem>
      </Accordion>
    </>
  )
}

export default TransactionForm
