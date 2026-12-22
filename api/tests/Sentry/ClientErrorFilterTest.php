<?php

declare(strict_types=1);

namespace App\Tests\Sentry;

use App\Sentry\ClientErrorFilter;
use Doctrine\DBAL\Driver\PDO\Exception as DoctrinePdoException;
use Doctrine\DBAL\Exception\ConnectionException;
use Doctrine\DBAL\Exception\ConnectionLost;
use PHPUnit\Framework\TestCase;
use Sentry\Event;
use Sentry\EventHint;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

class ClientErrorFilterTest extends TestCase
{
    private const CONNECTION_REFUSED = 'SQLSTATE[08006] [7] connection to server at "database" (10.0.0.1), port 5432 failed: Connection refused';
    private const DATABASE_DOES_NOT_EXIST = 'SQLSTATE[08006] [7] FATAL:  database "app" does not exist';
    private const ADMIN_SHUTDOWN = 'SQLSTATE[57P01]: Admin shutdown: 7 FATAL:  terminating connection due to administrator command';

    /**
     * @return iterable<string, array{\Throwable}>
     */
    public static function databaseConnectionErrors(): iterable
    {
        yield 'connection refused' => [new ConnectionException(self::pdoException(self::CONNECTION_REFUSED), null)];
        yield 'database does not exist' => [new ConnectionException(self::pdoException(self::DATABASE_DOES_NOT_EXIST), null)];
        yield 'connection lost' => [new ConnectionLost(self::pdoException('server closed the connection unexpectedly'), null)];
        yield 'raw PDOException' => [new \PDOException(self::CONNECTION_REFUSED)];
        yield 'admin shutdown' => [self::pdoException(self::ADMIN_SHUTDOWN)];
        yield 'wrapped in the previous chain' => [new \RuntimeException('Command failed', 0, new \LogicException(
            'Transport failed',
            0,
            new ConnectionException(self::pdoException(self::CONNECTION_REFUSED), null),
        ))];
    }

    /**
     * @dataProvider databaseConnectionErrors
     */
    public function testDatabaseConnectionErrorIsDroppedInNonProd(\Throwable $exception): void
    {
        self::assertNull($this->filter('nonprod', $exception));
    }

    /**
     * @dataProvider databaseConnectionErrors
     */
    public function testDatabaseConnectionErrorIsKeptInProd(\Throwable $exception): void
    {
        self::assertNotNull($this->filter('production', $exception));
        self::assertNotNull($this->filter('prod', $exception));
    }

    public function testDatabaseConnectionErrorIsKeptWhenEnvironmentIsUnknown(): void
    {
        $exception = new ConnectionException(self::pdoException(self::CONNECTION_REFUSED), null);

        self::assertNotNull($this->filter(null, $exception));
        self::assertNotNull($this->filter('', $exception));
        self::assertNotNull($this->filter('something-else', $exception));
    }

    public function testOtherErrorIsKeptInNonProd(): void
    {
        self::assertNotNull($this->filter('nonprod', new \RuntimeException('Boom')));
        self::assertNotNull($this->filter('nonprod', new \PDOException('SQLSTATE[42P01]: Undefined table')));
    }

    public function testClientErrorIsStillDropped(): void
    {
        self::assertNull($this->filter('production', new NotFoundHttpException()));
    }

    private function filter(?string $environment, \Throwable $exception): ?Event
    {
        $event = Event::createEvent();
        $event->setEnvironment($environment);

        return (new ClientErrorFilter())($event, EventHint::fromArray(['exception' => $exception]));
    }

    private static function pdoException(string $message): DoctrinePdoException
    {
        return DoctrinePdoException::new(new \PDOException($message));
    }
}
