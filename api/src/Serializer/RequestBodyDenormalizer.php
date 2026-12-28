<?php

declare(strict_types=1);

namespace App\Serializer;

use Symfony\Component\Serializer\Exception\UnexpectedValueException;
use Symfony\Component\Serializer\Normalizer\DenormalizerInterface;

/**
 * Rejects request bodies that are not an object. Relations are not concerned: they can still be written as IRIs.
 */
final class RequestBodyDenormalizer implements DenormalizerInterface
{
    public function denormalize(mixed $data, string $type, ?string $format = null, array $context = []): never
    {
        throw new UnexpectedValueException('The request body must be an object.');
    }

    public function supportsDenormalization(mixed $data, string $type, ?string $format = null, array $context = []): bool
    {
        // API Platform sets "operation" for the request body, and "api_denormalize" as soon as it goes down to its properties
        return !is_array($data) && isset($context['operation']) && !isset($context['api_denormalize']);
    }

    public function getSupportedTypes(?string $format): array
    {
        return ['*' => false];
    }
}
