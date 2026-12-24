import type { MakeWordInput } from '@michigo/core/schemas';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';

import { orpc } from '@/lib/rpc';

/** Makes a text one word, and has the Sources that hold it read again. */
export function useMakeWord(onMade: (wordId: number) => void) {
    const queryClient = useQueryClient();
    const router = useRouter();
    const { mutateAsync, isPending, isSuccess } = useMutation(
        // The recount goes by the last word that was made, so it must not be forgotten.
        orpc.words.make.mutationOptions({ gcTime: Infinity })
    );

    return {
        isPending,
        isSuccess,
        make: async (input: MakeWordInput) => {
            onMade(await mutateAsync(input));
            // The text is kept for good. The loader reads the open Source again.
            queryClient.removeQueries({ queryKey: orpc.sources.read.key() });
            void router.invalidate();
        }
    };
}
