import { Box, Button, Center, Heading, Text } from '@chakra-ui/react';
import Link from 'next/link';

export default function NotFound() {
    return (
        <Center minH="70vh" flexDirection="column" gap={4} textAlign="center" px={4}>
            <Heading>404</Heading>
            <Text>Page not found</Text>
            <Link href="/">
                <Button>Back Home</Button>
            </Link>
        </Center>
    );
}
