<?php

declare(strict_types=1);

namespace App\Sentry;

use ApiPlatform\Metadata\Exception\HttpExceptionInterface as ApiPlatformHttpException;
use ApiPlatform\Metadata\Exception\InvalidArgumentException as ApiPlatformInvalidArgumentException;
use ApiPlatform\Metadata\Exception\ItemNotFoundException;
use ApiPlatform\Metadata\Exception\ProblemExceptionInterface;
use ApiPlatform\Validator\Exception\ValidationException;
use Doctrine\DBAL\Driver\PDO\Exception as DoctrinePdoException;
use Doctrine\DBAL\Exception\ConnectionException;
use Sentry\Event;
use Sentry\EventHint;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Symfony\Component\Security\Core\Exception\AccessDeniedException;
use Symfony\Component\Security\Core\Exception\AuthenticationException;
use Symfony\Component\Serializer\Exception\ExceptionInterface as SerializerException;

/**
 * Sentry "before_send" callback: client errors (4xx) are not reported, only 5xx and unexpected exceptions.
 * In non-prod environments, database connection errors are not reported either.
 */
final class ClientErrorFilter
{
    /**
     * Explicit allow-list: an unknown or empty environment is treated as production.
     */
    private const NON_PROD_ENVIRONMENTS = ['nonprod', 'staging', 'preprod'];

    public function __invoke(Event $event, ?EventHint $hint = null): ?Event
    {
        $exception = $hint?->exception;

        if (null !== $exception && $this->isClientError($exception)) {
            return null;
        }

        // Non-prod environments are shut down at night and on weekends: the DB is unreachable while they restart
        if (null !== $exception
            && \in_array($event->getEnvironment(), self::NON_PROD_ENVIRONMENTS, true)
            && $this->isDatabaseConnectionError($exception)
        ) {
            return null;
        }

        return $event;
    }

    private function isDatabaseConnectionError(\Throwable $exception): bool
    {
        // Messenger wraps the original exception (HandlerFailedException, TransportException...): walk the chain
        for ($current = $exception; null !== $current; $current = $current->getPrevious()) {
            // Also covers ConnectionLost, which extends ConnectionException
            if ($current instanceof ConnectionException) {
                return true;
            }

            if (($current instanceof \PDOException || $current instanceof DoctrinePdoException)
                && (str_contains($current->getMessage(), 'SQLSTATE[08006]')
                    || str_contains($current->getMessage(), 'terminating connection due to administrator command'))
            ) {
                return true;
            }
        }

        return false;
    }

    private function isClientError(\Throwable $exception): bool
    {
        // Mapped to 4xx by API Platform (invalid body, validation errors, security, unknown resource...)
        if ($exception instanceof AccessDeniedException
            || $exception instanceof AuthenticationException
            || $exception instanceof ValidationException
            || $exception instanceof SerializerException
            || $exception instanceof ItemNotFoundException
            || $exception instanceof ApiPlatformInvalidArgumentException
        ) {
            return true;
        }

        $status = match (true) {
            $exception instanceof HttpExceptionInterface => $exception->getStatusCode(),
            $exception instanceof ApiPlatformHttpException => $exception->getStatusCode(),
            $exception instanceof ProblemExceptionInterface => $exception->getStatus(),
            default => null,
        };

        return null !== $status && $status >= 400 && $status < 500;
    }
}
