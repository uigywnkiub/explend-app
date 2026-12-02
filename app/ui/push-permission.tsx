'use client'

import { useEffect } from 'react'
import toast from 'react-hot-toast'
import { PiBellFill } from 'react-icons/pi'

import {
  Button,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  useDisclosure,
} from '@heroui/react'
import { haptic } from 'ios-haptics'

import { registerPushSubscription } from '../lib/push-subscription'

export default function PushPermission() {
  const { isOpen, onOpen, onOpenChange } = useDisclosure()

  useEffect(() => {
    if (
      !('Notification' in window) ||
      !('serviceWorker' in navigator) ||
      !('PushManager' in window)
    ) {
      return
    }

    if (Notification.permission === 'default') {
      onOpen()
    } else if (Notification.permission === 'denied') {
      toast.error('Notifications are blocked in your browser settings.', {
        id: 'push-notifications-blocked',
      })
    } else if (Notification.permission === 'granted') {
      void registerPushSubscription().catch((error: unknown) => {
        toast.error(
          error instanceof Error
            ? error.message
            : 'Could not sync push subscription.',
          { id: 'push-subscription-sync-error' },
        )
      })
    }
  }, [onOpen])

  const onEnable = async (onClose: () => void) => {
    haptic()
    onClose()
    try {
      await registerPushSubscription({ requestPermission: true })
      if (Notification.permission === 'granted') {
        haptic.confirm()
        toast.success('Push notifications enabled on this device.')
      } else {
        haptic.error()
        toast.error(
          'Allow notifications in your browser settings to enable push.',
        )
      }
    } catch (error) {
      haptic.error()
      toast.error(
        error instanceof Error
          ? error.message
          : 'Could not enable push notifications.',
      )
    }
  }

  return (
    <Modal isOpen={isOpen} onOpenChange={onOpenChange}>
      <ModalContent>
        {(onClose) => (
          <>
            <ModalHeader className='flex items-center gap-2'>
              <PiBellFill />
              <span>Push Notifications</span>
            </ModalHeader>
            <ModalBody>
              <p>Stay informed with timely notifications.</p>
            </ModalBody>
            <ModalFooter>
              <Button color='primary' onPress={() => onEnable(onClose)}>
                Review
              </Button>
            </ModalFooter>
          </>
        )}
      </ModalContent>
    </Modal>
  )
}
