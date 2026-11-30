import React from 'react';
import { Image, View } from 'react-native';
import { IconButton } from 'react-native-paper';
import { HomeBox, type Attachment } from './api';
import { c } from './ui';

type Props = {
  api: HomeBox;
  itemId: string;
  attachments: Attachment[];
  height?: number;
  onRemove?: (photo: Attachment) => void;
  disabled?: boolean;
};

export function SavedPhotos({ api, itemId, attachments, height = 245, onRemove, disabled }: Props) {
  return (
    <>
      {(attachments ?? []).filter(file => file.type === 'photo').map((file, index) => {
        const label = file.title || '照片 ' + (index + 1);
        return (
          <View key={file.id}>
            <Image
              accessible
              accessibilityRole="image"
              accessibilityLabel={label}
              source={api.image(itemId, file.id)}
              resizeMode="contain"
              style={{ width: '100%', height, borderRadius: 12, backgroundColor: '#E9EEE5' }}
            />
            {onRemove && (
              <IconButton
                icon="trash-can-outline"
                accessibilityLabel={'删除照片：' + label}
                iconColor={c.danger}
                containerColor={c.paper}
                disabled={disabled}
                onPress={() => onRemove(file)}
                style={{ position: 'absolute', top: 2, right: 2, width: 48, height: 48, borderRadius: 24 }}
              />
            )}
          </View>
        );
      })}
    </>
  );
}
